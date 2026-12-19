/*
    Chat21Client

    v0.1.12.8

    @Author Andrea Sponziello
    @Member Gabriele Panico
    (c) Tiledesk 2020
*/

let mqtt = require('./mqtt/4.2.6/mqtt.min.js');
// let mqtt = require('mqtt')
// let axios = require('axios');

const _CLIENTADDED = "/clientadded"
const _CLIENTUPDATED = "/clientupdated"
const _CLIENTDELETED = "/clientdeleted"
const CALLBACK_TYPE_ON_MESSAGE_UPDATED_FOR_CONVERSATION = "onMessageUpdatedForConversation"
const CALLBACK_TYPE_ON_MESSAGE_ADDED_FOR_CONVERSATION = "onMessageAddedForConversation"

// Token-provider mode (keycloak), see setTokenProvider(). Without a provider none of this is used.
const TOKEN_REFRESH_MARGIN_MS = 30 * 1000;  // planned refresh at the token's exp - 30 s
const RECONNECT_BASE_MS = 1000;             // reconnect backoff: 1 s, doubling per consecutive failure...
const RECONNECT_MAX_MS = 30 * 1000;         // ...capped at 30 s
const SCOPE_REFUSAL_WINDOW_MS = 2000;       // a close this soon after a subscribe/publish is a scope refusal
const SCOPE_REFUSAL_LIMIT = 3;              // consecutive scope refusals before giving up ('refused')
const CONNACK_REFUSAL_CODES = [4, 5];       // CONNACK return codes: bad username or password, not authorized
const CONNACK_REFUSAL_LIMIT = 3;            // CONNACK refusals with no successful connect between: 'refused'
const CLOSE_TIMEOUT_MS = 2000;              // close(): longest wait for UNSUBSCRIBE / DISCONNECT before ending anyway
const MAX_TIMER_DELAY_MS = 2147483647;      // setTimeout's largest delay (2^31 - 1 ms); larger ones fire at once
const MIN_REFRESH_DELAY_MS = 5 * 1000;      // a planned refresh never runs sooner than this after a (re)connect
const CLOCK_SKEW_SAMPLES = 4;               // the last new tokens whose age by the browser clock is kept
const CLOCK_SKEW_TOLERANCE_MS = 60 * 1000;  // an estimated clock offset this small is token age, not a wrong clock
const CLOSE_REASON_CLOSE = 'close';
const CLOSE_REASON_REFUSED = 'refused';
// The inbox subscription in provider mode: QoS 1 on the persistent session (clean:false). A message the broker hands to
// the connection at the instant of a planned refresh's DISCONNECT is not acknowledged, so the broker redelivers it on
// the next connection (QoS 0 lost it). QoS 1 is at least once: a redelivery (DUP flag) of a message already handled is
// dropped (see _isRedelivered). legacy / dual keep today's QoS 0 subscription.
const PROVIDER_INBOX_QOS = 1;
const REDELIVERY_MEMORY = 256;              // the last inbox messages remembered to recognise a redelivered copy

class Chat21Client {
    constructor(options) {
        // console.log('CHAT21-CLIENT.JS  HELLO ', mqtt)
        this.client = null;
        this.reconnections = 0 // just to check how many reconnections
        this.client_id = this.uuidv4();
        this.log = options.log ? true : false;
    
        if (options && options.MQTTendpoint) {
            if (options.MQTTendpoint.startsWith('/')) {
                if (this.log) {
                    console.log("MQTTendpoint relative url");
                }
                var loc = window.location, new_uri;
                if(window.frameElement && window.frameElement.getAttribute('tiledesk_context') === 'parent'){
                    loc = window.parent.location
                }
                if (loc.protocol === "https:") {
                    // new_uri = "wss:";
                    new_uri = "mqtt:";
                    
                } else {
                    // new_uri = "ws:";
                    new_uri = "mqtt:";
                }
                new_uri += "//" + loc.host;
                // new_uri += loc.pathname + "/to/ws";
                new_uri += options.MQTTendpoint;
                this.endpoint = new_uri
            } else {
                this.endpoint = options.MQTTendpoint
            }
            
        }
        else {
            this.endpoint = "ws://34.253.207.0:15675/ws"
        }
        this.APIendpoint = options.APIendpoint;
        this.appid = options.appId;
        if (this.log) {
            console.log("final endpoint:", this.endpoint);
        }
        this.user_id = null;
        this.jwt = null;
        this.last_handler = 0;
        
        // this.onMessageCallbacks = new Map();
        // this.onConnectCallbacks = new Map();
        
        this.onConversationAddedCallbacks = new Map();
        this.onConversationUpdatedCallbacks = new Map();
        this.onConversationDeletedCallbacks = new Map();
        this.onArchivedConversationAddedCallbacks = new Map();
        this.onArchivedConversationDeletedCallbacks = new Map();
        this.onMessageAddedCallbacks = new Map();
        this.onMessageUpdatedCallbacks = new Map();
        this.onGroupUpdatedCallbacks = new Map();
        this.callbackHandlers = new Map();
        this.on_message_handler = null;
        this.topic_inbox = null;
        this.connected = false
        // token-provider mode (keycloak): see setTokenProvider()
        this.tokenProvider = null;
        this._providerEpoch = 0;       // bumped by connect() / close() / setTokenProvider(): stale work drops out
        this._providerUserId = null;   // user of the persistent session bound to client_id
        this._connectCallback = null;
        this._disconnectCallback = null;
        this._reconnectTimer = null;
        this._refreshTimer = null;
        this._reconnectFailures = 0;   // consecutive failed reconnects (backoff exponent)
        this._scopeRefusals = 0;       // consecutive closes within SCOPE_REFUSAL_WINDOW_MS of a subscribe/publish
        this._connackRefusals = 0;     // CONNACK refusals (rc 4 / 5) since the last successful connect
        this._lastScopedOpAt = 0;
        this._refreshing = false;      // our own DISCONNECT before a planned refresh: its close is expected
        this._refreshEndTimer = null;  // planned refresh: fallback when its DISCONNECT never completes
        this._tokenReceivedAt = 0;     // browser time at which this.jwt was first received
        this._receivedJwt = null;
        this._clockSamples = [];       // browser time at receipt - iat, of the last new tokens (_clockOffsetMs)
        this._handledInbox = new Set(); // provider mode: topic + payload of the last inbox messages handled
    }

    /** mqtt.js connect; a seam for specs only (they replace it with a fake client factory). */
    static mqttConnect(endpoint, options) {
        return mqtt.connect(endpoint, options);
    }

    subscribeToMyConversations(subscribedCallback) { // MESSAGES ETC.
        // WILDCARS:
        // MQTT: https://www.hivemq.com/blog/mqtt-essentials-part-5-mqtt-topics-best-practices/
        // RABBITMQ: https://www.cloudamqp.com/blog/2015-09-03-part4-rabbitmq-for-beginners-exchanges-routing-keys-bindings.html#topic-exchange
        this.topic_inbox = 'apps/tilechat/users/' + this.user_id + "/#"
        if (this.log) {
            console.log("subscribing to:", this.user_id, "topic", this.topic_inbox);
        }
        this._subscribeInbox(this.client, (err)  => {
            if (err) {
                console.error("An error occurred while subscribing user", this.user_id, "on topic:", this.topic_inbox, "Error:", err);
            }
            if (this.log) {
                console.log("subscribed to:", this.topic_inbox, " with err", err)
            }
            subscribedCallback();
        });
    }

    /** The inbox subscription: QoS 1 in provider mode (keycloak), today's QoS 0 subscribe otherwise (legacy / dual). */
    _subscribeInbox(client, callback) {
        if (this.tokenProvider) {
            client.subscribe(this.topic_inbox, { qos: PROVIDER_INBOX_QOS }, callback);
        } else {
            client.subscribe(this.topic_inbox, callback);
        }
    }

    /**
     * Provider mode only: true for a redelivered copy (DUP flag, QoS 1 at least once) of an inbox message already
     * handled, which is then dropped (it would show twice and count twice in the unread badges). A redelivered message
     * not handled before (the old connection never processed it) is handled. legacy / dual: always false.
     */
    _isRedelivered(topic, message, packet) {
        if (!this.tokenProvider) {
            return false;
        }
        const key = topic + '\n' + message.toString();
        if (this._handledInbox.has(key)) {
            if (packet && packet.dup) {
                return true;
            }
            this._handledInbox.delete(key); // the same content again, not a redelivery: handled, remembered as latest
        }
        this._handledInbox.add(key);
        if (this._handledInbox.size > REDELIVERY_MEMORY) {
            this._handledInbox.delete(this._handledInbox.values().next().value);
        }
        return false;
    }

    sendMessage(text, type, recipient_id, recipient_fullname, sender_fullname, attributes, metadata, channel_type, callback) {
        // console.log("sendMessage sattributes:", attributes);
        let dest_topic = `apps/${this.appid}/outgoing/users/${this.user_id}/messages/${recipient_id}/outgoing`
        // console.log("dest_topic:", dest_topic)
        let outgoing_message = {
            text: text,
            type: type,
            recipient_fullname: recipient_fullname,
            sender_fullname: sender_fullname,
            attributes: attributes,
            metadata: metadata,
            channel_type: channel_type
        }
        // console.log("outgoing_message:", outgoing_message)
        const payload = JSON.stringify(outgoing_message)
        this.client.publish(dest_topic, payload, null, (err) => {
            callback(err, outgoing_message)
        })
    }

    basicMessageBuilder(text, type, recipient_fullname, sender_fullname, attributes, metadata, channel_type) {
        let outgoing_message = {
            text: text,
            type: type,
            recipient_fullname: recipient_fullname,
            sender_fullname: sender_fullname,
            attributes: attributes,
            metadata: metadata,
            channel_type: channel_type
        }
        return outgoing_message;
    }

    sendMessageRaw(outgoing_message, recipient_id, callback) {
        // callback - function (err)
        // console.log("recipient_id:", recipient_id)
        let dest_topic = `apps/${this.appid}/outgoing/users/${this.user_id}/messages/${recipient_id}/outgoing`
        if (this.log) {
            console.log("dest_topic:", dest_topic)
        }
        // let outgoing_message = {
        //     text: text,
        //     type: type,
        //     recipient_fullname: recipient_fullname,
        //     sender_fullname: sender_fullname,
        //     attributes: attributes,
        //     metadata: metadata,
        //     channel_type: channel_type
        // }
        // console.log("outgoing_message:", outgoing_message)
        const payload = JSON.stringify(outgoing_message)
        this.client.publish(dest_topic, payload, null, (err) => {
            callback(err, outgoing_message)
        });
    }

    updateMessageStatus(messageId, conversWith, status, callback) {
        // callback - function (err)
        if (this.log) {
            console.log("updating recipient_id:", messageId, "on conversWith", conversWith, "status", status)
        }
        // 'apps/tilechat/users/USER_ID/messages/CONVERS_WITH/MESSAGE_ID/update'
        let dest_topic = `apps/${this.appid}/users/${this.user_id}/messages/${conversWith}/${messageId}/update`
        if (this.log) {
            console.log("update dest_topic:", dest_topic);
        }
        let message_patch = {
            status: status
        }
        const payload = JSON.stringify(message_patch)
        if (this.log) {
            console.log("payload:", payload)
        }
        this.client.publish(dest_topic, payload, null, (err) => {
            if (callback) {
                callback(err, message_patch)
            }
        })
    }

    updateConversationIsNew(conversWith, is_new, callback) {
        // callback - function (err)
        if (this.log) {
            console.log("updating conversation with:", conversWith, "is_new", is_new);
        }
        // 'apps/tilechat/users/USER_ID/conversations/CONVERS_WITH/update'
        let dest_topic = `apps/${this.appid}/users/${this.user_id}/conversations/${conversWith}/update` //'apps/tilechat/users/' + this.user_id + '/conversations/' + conversWith + '/update'
        if (this.log) {
            console.log("update dest_topic:", dest_topic);
        }
        let patch = {
            is_new: is_new
        }
        const payload = JSON.stringify(patch)
        if (this.log) {
            console.log("payload:", payload);
        }
        this.client.publish(dest_topic, payload, null, (err) => {
            if (callback) {
                callback(err)
            }
        })
    }

    groupCreate(name, group_id, members, callback) {
        // example:
        // {
        //     "group_id":"group-tiledeskteam",
        //     "group_name":"Tiledesk Team",
        //     "group_members":{
        //         "608bc83b3d0b3e494f4d0578":1,
        //         "608bc81f3d0b3e494f4d0575":1,
        //         "6067513cb64a9b1ba259839c":1
        //     }
        // }

        // callback - function (err)
        if (this.log) {
            console.log("creating group:", name, "id", group_id, "members", members)
        }
        // who creates the group is also group-owner
        // ex.: http://localhost:8004/api/tilechat/04-ANDREASPONZIELLO/groups
        // let data = {
        //     group_name: name,
        //     group_id: group_id,
        //     group_members: members
        // }
        // let headers = {
        //     "authorization": this.jwt,
        //     "Content-Type": "application/json;charset=UTF-8"
        // }

        const URL = `${this.APIendpoint}/${this.appid}/groups`
        if (this.log) {
            console.log("creating group...", URL)
        }
        let options = {
            url: URL,
            headers: {
                "Authorization": this.authorization(),
                "Content-Type": "application/json;charset=UTF-8"
            },
            data: {
                group_name: name,
                group_id: group_id,
                group_members: members
            },
            method: 'POST'
        }
        Chat21Client.myrequest(options, (err, response, json) => {
            if (err) {
                callback(err, null);
            }
            else if (json && callback) {
                callback(null, json);
            }
        }, this.log);
    }

    groupData(group_id, callback) {
        const URL = `${this.APIendpoint}/${this.appid}/groups/${group_id}`
        // console.log("creating group...", URL)
        let options = {
            url: URL,
            headers: {
                "Authorization": this.authorization(),
                "Content-Type": "application/json;charset=UTF-8"
            },
            method: 'GET'
        }
        Chat21Client.myrequest(options, (err, response, json) => {
            if (err) {
                callback(err, null);
            }
            else if (json && callback) {
                callback(null, json);
            }
        }, this.log);
        // const URL = `${this.APIendpoint}/${this.appid}/groups/${group_id}`
        // console.log("getting group...", URL)
        // var xmlhttp = new XMLHttpRequest();
        // xmlhttp.open("GET", URL, true);
        // xmlhttp.setRequestHeader("authorization", this.jwt);
        // xmlhttp.onreadystatechange = function() {
        //     if (callback && xmlhttp.readyState == 4 && xmlhttp.status == 200 && xmlhttp.responseText) {
        //         try {
        //             const json = JSON.parse(xmlhttp.responseText)
        //             callback(null, json.result)
        //         }
        //         catch (err) {
        //             console.error("parsing json ERROR", err)
        //             callback(err, null)
        //         }
        //     }
        // };
        // xmlhttp.send(null);
    }

    groupLeave(group_id, member_id, callback) {
        if (this.log) {
            console.log("leaving group:", group_id);
        }
        const URL = `${this.APIendpoint}/${this.appid}/groups/${group_id}/members/${member_id}`
        if (this.log) {
            console.log("leaving group:", URL)
        }
        let options = {
            url: URL,
            headers: {
                "Authorization": this.authorization(),
                "Content-Type": "application/json;charset=UTF-8"
            },
            method: 'DELETE'
        }
        Chat21Client.myrequest(options, (err, response, json) => {
            if (err) {
                callback(err, null);
            }
            else if (callback) {
                callback(null, json);
            }
        }, this.log);
    }

    groupJoin(group_id, member_id, callback) {
        if (this.log) {
            console.log("leaving group:", group_id);
        }
        const URL = `${this.APIendpoint}/${this.appid}/groups/${group_id}/members`
        if (this.log) {
            console.log("joining group:", URL)
        }
        let options = {
            url: URL,
            headers: {
                "Authorization": this.authorization(),
                "Content-Type": "application/json;charset=UTF-8"
            },
            data: {
                member_id: member_id
            },
            method: 'POST'
        }
        Chat21Client.myrequest(options, (err, response, json) => {
            if (err) {
                callback(err, null);
            }
            else if (callback) {
                callback(null, json);
            }
        }, this.log);
    }

    groupSetMembers(group_id, members, callback) {
        // example:
        // {
        //     "members":{
        //         "608bc83b3d0b3e494f4d0578":1,
        //         "608bc81f3d0b3e494f4d0575":1,
        //         "6067513cb64a9b1ba259839c":1
        //     }
        // }
        if (this.log) {
            console.log("setting group members of", group_id, "members", members)
        }
        const URL = `${this.APIendpoint}/${this.appid}/groups/${group_id}/members`
        if (this.log) {
            console.log("setting group members...", URL)
        }
        let options = {
            url: URL,
            headers: {
                "Authorization": this.authorization(),
                "Content-Type": "application/json;charset=UTF-8"
            },
            data: {
                members: members
            },
            method: 'PUT'
        }
        Chat21Client.myrequest(options, (err, response, json) => {
            if (err) {
                callback(err, null);
            }
            else if (json && callback) {
                callback(null, json);
            }
        }, this.log);
    }

    saveInstance(instance_id, data, callback) {
        if (this.log) {
            console.log("saving instance_id:", instance_id, "data", data);
        }

        // /:app_id/:user_id/instances/:instance_id
        const URL = `${this.APIendpoint}/${this.appid}/${this.user_id}/instances/${instance_id}`
        if (this.log) {
            console.log("saving instance...");
        }
        let options = {
            url: URL,
            headers: {
                "Authorization": this.authorization(),
                "Content-Type": "application/json;charset=UTF-8"
            },
            data: data,
            method: 'POST'
        }
        Chat21Client.myrequest(options, (err, response, json) => {
            if (err) {
                callback(err, null);
            }
            else if (json && callback) {
                callback(null, json);
            }
        }, this.log);
    }

    archiveConversation(conversWith, callback) {
        // callback - function (err) 
        if (this.log) {
            console.log("archiving conversation with:", conversWith)
        }
        // 'apps/tilechat/users/USER_ID/conversations/CONVERS_WITH/archive'
        let dest_topic = 'apps/tilechat/users/' + this.user_id + '/conversations/' + conversWith + '/archive'
        if (this.log) {
            console.log("archive dest_topic:", dest_topic)
        }
        // let patch = {
        //     action: 'archive'
        // }
        const payload = JSON.stringify({})
        // console.log("payload:", payload)
        this.client.publish(dest_topic, payload, null, (err) => {
            if (callback) {
                callback(err)
            }
        })
    }

    // onMessage(callback) {
    //     this.last_handler++
    //     this.onMessageCallbacks.set(this.last_handler, callback)
    //     return this.last_handler;
    // }

    onConversationAdded(callback) {
        this.last_handler++
        this.onConversationAddedCallbacks.set(this.last_handler, callback)
        return this.last_handler;
    }

    onConversationUpdated(callback) {
        this.last_handler++
        this.onConversationUpdatedCallbacks.set(this.last_handler, callback)
        return this.last_handler;
    }

    onConversationDeleted(callback) {
        this.last_handler++
        this.onConversationDeletedCallbacks.set(this.last_handler, callback)
        return this.last_handler;
    }

    onArchivedConversationAdded(callback) {
        this.last_handler++
        this.onArchivedConversationAddedCallbacks.set(this.last_handler, callback)
        return this.last_handler;
    }

    onArchivedConversationDeleted(callback) {
        this.last_handler++
        this.onArchivedConversationDeletedCallbacks.set(this.last_handler, callback)
        return this.last_handler;
    }

    onMessageAdded(callback) {
        this.last_handler++
        this.onMessageAddedCallbacks.set(this.last_handler, callback)
        return this.last_handler;
    }

    onMessageAddedInConversation(conversWith, callback) {
        this.last_handler++
        const callback_obj = {
            "type": CALLBACK_TYPE_ON_MESSAGE_ADDED_FOR_CONVERSATION,
            "conversWith": conversWith,
            "callback": callback
        }
        this.callbackHandlers.set(this.last_handler, callback_obj)
        // TODO (for performance): addToMessageAddedInConversationCallbacks(conversWith, this.last_handler)

        // this.callbackHandlers = new Map();
        // key: handler_id
        // value: {
        //     "type": "messageAddedInConversation",
        //     "conversWith": "ID",
        //     "callback": callback
        // }
        return this.last_handler;
    }

    onMessageUpdatedInConversation(conversWith, callback) {
        this.last_handler++
        const callback_obj = {
            "type": CALLBACK_TYPE_ON_MESSAGE_UPDATED_FOR_CONVERSATION,
            "conversWith": conversWith,
            "callback": callback
        }
        this.callbackHandlers.set(this.last_handler, callback_obj)

        // this.last_handler++
        // callback_obj = {
        //     "conversWith": conversWith,
        //     "callback": callback
        // }
        // this.onMessageUpdatedCallbacks.set(this.last_handler, callback_obj)
        return this.last_handler;
    }

    onMessageUpdated(callback) {
        this.last_handler += 1
        this.onMessageUpdatedCallbacks.set(this.last_handler, callback)
        return this.last_handler;
    }

    onGroupUpdated(callback) {
        this.last_handler += 1
        this.onGroupUpdatedCallbacks.set(this.last_handler, callback)
        return this.last_handler;
    }

    removeOnMessageAddedHandler(handler) {
        this.onMessageAddedCallbacks.delete(handler);
    }

    removeOnGroupUpdatedHandler(handler) {
        this.onGroupUpdatedCallbacks.delete(handler);
    }

    start(subscribedCallback) {
        if (this.on_message_handler) {
            if (this.log) {
                console.log("this.on_message_handler already subscribed. Reconnected num", this.reconnections)
            }
            subscribedCallback();
            return
        }
        this.subscribeToMyConversations(() => {
            // no more than one "on_message" handler, thanks.
            // console.log("Subscribed to MyConversations.");
            this.on_message_handler = this.client.on('message', (topic, message, packet) => {
                if (this._isRedelivered(topic, message, packet)) {
                    if (this.log) {
                        console.log("redelivered message dropped (already handled), topic:" + topic)
                    }
                    return;
                }
                if (this.log) {
                    console.log("topic:" + topic + "\nmessage payload:" + message)
                }
                const _topic = this.parseTopic(topic)
                if (!_topic) {
                    if (this.log) {
                        console.log("Invalid message topic:", topic);
                    }
                    return;
                }
                const conversWith = _topic.conversWith
                try {
                    const message_json = JSON.parse(message.toString())
                    

                    // TEMPORARILY DISABLED, ADDED-CONVERSATIONS ARE OBSERVED BY NEW MESSAGES.
                    // MOVED TO: this.onMessageAddedCallbacks
                    // if (this.onConversationAddedCallbacks) {
                    //     if (topic.includes("/conversations/") && topic.endsWith(_CLIENTADDED)) {
                    //         // map.forEach((value, key, map) =>)
                    //         this.onConversationAddedCallbacks.forEach((callback, handler, map) => {
                    //             callback(message_json, _topic)
                    //         });
                    //     }
                    // }

                    if (this.onConversationUpdatedCallbacks) {
                        // example topic: apps.tilechat.users.ME.conversations.CONVERS-WITH.clientdeleted
                        if (topic.includes("/conversations/") && topic.endsWith(_CLIENTUPDATED)) {
                            if (this.log) {
                                console.log("conversation updated! /conversations/, topic:", topic)
                            }
                            // map.forEach((value, key, map) =>)
                            this.onConversationUpdatedCallbacks.forEach((callback, handler, map) => {
                                callback(JSON.parse(message.toString()), _topic)
                            });
                        }
                    }

                    if (this.onConversationDeletedCallbacks) {
                        if (topic.includes("/conversations/") && topic.endsWith(_CLIENTDELETED)) {
                            // map.forEach((value, key, map) =>)
                            if (this.log) {
                                console.log("conversation deleted! /conversations/, topic:", topic, message.toString() );
                            }
                            this.onConversationDeletedCallbacks.forEach((callback, handler, map) => {
                                callback(JSON.parse(message.toString()), _topic)
                            });
                        }
                    }

                    if (this.onArchivedConversationAddedCallbacks) {
                        if (topic.includes("/archived_conversations/") && topic.endsWith(_CLIENTADDED)) {
                            // map.forEach((value, key, map) =>)
                            this.onArchivedConversationAddedCallbacks.forEach((callback, handler, map) => {
                                callback(JSON.parse(message.toString()), _topic)
                            });
                        }
                    }

                    if (this.onArchivedConversationDeletedCallbacks) {
                        if (topic.includes("/archived_conversations/") && topic.endsWith(_CLIENTDELETED)) {
                            // map.forEach((value, key, map) =>)
                            this.onArchivedConversationDeletedCallbacks.forEach((callback, handler, map) => {
                                callback(JSON.parse(message.toString()), _topic)
                            });
                        }
                    }

                    // *********************************************************
                    // This snippet is important to get all messages and notify
                    // conversation > added (to create a conversation entry)
                    // *********************************************************
                    // if (this.onMessageAddedCallbacks) {
                    //     console.log("ttttttttt")
                    if (topic.includes("/messages/") && topic.endsWith(_CLIENTADDED)) {
                        if (this.onMessageAddedCallbacks) {
                            this.onMessageAddedCallbacks.forEach((callback, handler, map) => {
                                // console.log("DEBUG: MESSAGE:", message)
                                callback(JSON.parse(message.toString()), _topic)
                            });
                        }
                        // Observing conversations added from messages
                        // console.log("Observing conversations added from messages", message_json);
                        // if (this.onConversationAddedCallbacks) {
                        let update_conversation = true;
                        
                        if (message_json.attributes && message_json.attributes.updateconversation == false) {
                            update_conversation = false
                        }
                        if (update_conversation && this.onConversationAddedCallbacks) {
                            this.onConversationAddedCallbacks.forEach((callback, handler, map) => {
                                message_json.is_new = true;
                                const message_for_conv_string = JSON.stringify(message_json);
                                callback(JSON.parse(message_for_conv_string), _topic)
                            });
                        }
                        // }
                    }
                    // }

                    if (this.onMessageUpdatedCallbacks) {
                        if (topic.includes("/messages/") && topic.endsWith(_CLIENTUPDATED)) {
                            this.onMessageUpdatedCallbacks.forEach((callback, handler, map) => {
                                callback(JSON.parse(message.toString()), _topic)
                            });
                        }
                    }

                    if (this.onGroupUpdatedCallbacks) {
                        if (topic.includes("/groups/") && topic.endsWith(_CLIENTUPDATED)) {
                            this.onGroupUpdatedCallbacks.forEach((callback, handler, map) => {
                                callback(JSON.parse(message.toString()), _topic)
                            });
                        }
                    }

                    // // ******* NEW!!
                    this.callbackHandlers.forEach((value, key, map) => {
                        const callback_obj = value
                        // callback_obj = {
                        //     "type": "onMessageUpdatedForConversation",
                        //     "conversWith": conversWith,
                        //     "callback": callback
                        // }
                        const type = callback_obj.type
                        if (topic.includes("/messages/") && topic.endsWith(_CLIENTADDED)) {
                            if (this.log) { console.log("/messages/_CLIENTADDED") }
                            if (type === CALLBACK_TYPE_ON_MESSAGE_ADDED_FOR_CONVERSATION) {
                                if (conversWith === callback_obj.conversWith) {
                                    if (this.log) { console.log("/messages/_CLIENTADDED on: ", conversWith)}
                                    callback_obj.callback(JSON.parse(message.toString()), _topic)
                                }
                            }
                        }
                        if (topic.includes("/messages/") && topic.endsWith(_CLIENTUPDATED)) {
                            if (this.log) {console.log("/messages/_CLIENTUPDATED")}
                            if (type === CALLBACK_TYPE_ON_MESSAGE_UPDATED_FOR_CONVERSATION) {
                                if (conversWith === callback_obj.conversWith) {
                                    if (this.log) {console.log("/messages/_CLIENTUPDATED on: ", conversWith);}
                                    callback_obj.callback(JSON.parse(message.toString()), _topic)
                                }
                            }
                        }
                    })
                    
                    // if (topic.includes("/messages/") && topic.endsWith(_CLIENTUPDATED)) {
                    //     this.onMessageUpdatedInConversationCallbacks.forEach((obj, handler, map) => {
                    //         if (conversWith === obj.conversWith) {
                    //             callback(message_json, _topic)
                    //         }
                    //     });
                    // }
                    

                }
                catch (err) {
                    console.error("ERROR:", err)
                }
            })
            subscribedCallback();
        })
        
        // console.log("HANDLER_:", this.on_message_handler)
    }

    parseTopic(topic) {
        var topic_parts = topic.split("/");
        // /apps/tilechat/users/(ME)/messages/RECIPIENT_ID/ACTION
        if (topic_parts.length >= 7) {
            const app_id = topic_parts[1];
            const sender_id = topic_parts[3];
            const recipient_id = topic_parts[5];
            const convers_with = recipient_id;
            const me = sender_id;
            const parsed = {
                "conversWith": convers_with
            }
            return parsed;
        }
        return null;
    }

    lastArchivedConversations(callback) {
        // ex.: http://localhost:8004/tilechat/04-ANDREASPONZIELLO/archived_conversations
        const URL = `${this.APIendpoint}/${this.appid}/${this.user_id}/archived_conversations`
        if (this.log) {console.log("getting last archived conversations...", URL)}
        var xmlhttp = new XMLHttpRequest();
        xmlhttp.open("GET", URL, true);
        xmlhttp.setRequestHeader("authorization", this.authorization());
        xmlhttp.onreadystatechange = function() {
            // console.log("onreadystatechange!")
            if (callback && xmlhttp.readyState == 4 && xmlhttp.status == 200 && xmlhttp.responseText) {
                try {
                    const json = JSON.parse(xmlhttp.responseText)
                    callback(null, json.result)
                }
                catch (err) {
                    console.error("parsing json ERROR", err)
                    callback(err, null)
                }
            }
        };
        xmlhttp.send(null);
    }

    lastConversations(archived, callback) {
        // ex.: http://localhost:8004/tilechat/04-ANDREASPONZIELLO/conversations
        const archived_url_part = archived ? '/archived' : '';
        const URL = `${this.APIendpoint}/${this.appid}/${this.user_id}/conversations` + archived_url_part;
        if (this.log) {console.log("getting last convs...", URL);}
        var xmlhttp = new XMLHttpRequest();
        xmlhttp.open("GET", URL, true);
        xmlhttp.setRequestHeader("authorization", this.authorization());
        xmlhttp.onreadystatechange = function() {
            // console.log("onreadystatechange!")
            if (callback && xmlhttp.readyState == 4 && xmlhttp.status == 200 && xmlhttp.responseText) {
                try {
                    const json = JSON.parse(xmlhttp.responseText)
                    callback(null, json.result)
                }
                catch (err) {
                    console.error("parsing json ERROR", err)
                    callback(err, null)
                }
            }
        };
        xmlhttp.send(null);
    }

    conversationDetail(conversWith, callback) {
        if (this.log) {
            console.log("conversationDetail(). searching on user:", this.user_id, " - conversWith:", conversWith)
        }
        this.crossConversationDetail(conversWith, false, callback);
    }

    archivedConversationDetail(conversWith, callback) {
        if (this.log) {
            console.log("archivedConversationDetail(). searching on user:", this.user_id, " - conversWith:", conversWith)
        }
        this.crossConversationDetail(conversWith, true, callback);
    }

    crossConversationDetail(conversWith, archived, callback) {
        if (this.log) {
            console.log("searching on user:", this.user_id, " - conv of conversWith:", conversWith, " - archived:", archived)
        }
        let path = "conversations";
        if (archived) {
            path = "archived_conversations"
        }
        // ex.: http://localhost:8004/tilechat/04-ANDREASPONZIELLO/conversations/CONVERS_WITH
        //const URL = `${this.APIendpoint}/${this.appid}/${this.user_id}/conversations/${conversWith}`
        const URL = `${this.APIendpoint}/${this.appid}/${this.user_id}/${path}/${conversWith}`
        if (this.log) {
            console.log("getting conversation detail:", URL);
            console.log("conversWith:", conversWith);
        }
        
        let options = {
            url: URL,
            headers: {
                "Authorization": this.authorization()
                // "Content-Type": "application/json;charset=UTF-8"
            },
            method: 'GET'
        }
        Chat21Client.myrequest(options, (err, response, json) => {
            if (this.log) {
                console.log("JSON...", json);
            }
            if (json && json.result && Array.isArray(json.result) && json.result.length ==1) {
                callback(null, json.result[0]);
            }
            else {
                callback(null, null);
            }
        }, this.log);
        
        // var xmlhttp = new XMLHttpRequest();
        // xmlhttp.open("GET", URL, true);
        // xmlhttp.setRequestHeader("authorization", this.jwt);
        // xmlhttp.onreadystatechange = function() {
        //     if (callback && xmlhttp.readyState == 4 && xmlhttp.status == 200 && xmlhttp.responseText) {
        //         try {
        //             const json = JSON.parse(xmlhttp.responseText);
        //             if (json && json.result && Array.isArray(json.result) && json.result.length ==1) {
        //                 callback(null, json.result[0]);
        //             }
        //             else {
        //                 callback({"message": "Incorrect conversation result."}, null);
        //             }
        //         }
        //         catch (err) {
        //             console.error("parsing json ERROR", err);
        //             callback(err, null);
        //         }
        //     }
        // };
        // xmlhttp.send(null);
    }

    lastMessages(convers_with, callback) {
        // console.log("START: ", this.user_id)
        // ex.: http://localhost:8004/tilechat/04-ANDREASPONZIELLO/conversations
        const URL = this.APIendpoint + "/" + this.appid + "/" + this.user_id + "/conversations/" + convers_with + "/messages"
        // console.log("getting last messages", URL)
        // console.log("END")
        var xmlhttp = new XMLHttpRequest();
        xmlhttp.open("GET", URL, true);
        xmlhttp.setRequestHeader("authorization", this.authorization());
        xmlhttp.onreadystatechange = function() {
            // console.log("onreadystatechange messages!")
            if (callback && xmlhttp.readyState == 4 && xmlhttp.status == 200 && xmlhttp.responseText) {
                // console.log("xmlhttp...", xmlhttp.responseText)
                try {
                    // console.log("parsing json messages")
                    const json = JSON.parse(xmlhttp.responseText)
                    callback(null, json.result)
                }
                catch (err) {
                    console.error("parsing json messages ERROR", err)
                    callback(err, null)
                }
            }
        };
        xmlhttp.send(null);
    }

    static myrequest(options, callback, log) {
        // url: options.url,
        // headers: options.headers,
        // data: options.data,
        // method: options.method
        if (log) {
          // method and URL only: the headers carry the Chat21 JWT (never log tokens)
          console.log("HTTP Request:", options.method, options.url);
        }
        if (isBrowser()) {
            let xmlhttp = new XMLHttpRequest();
            xmlhttp.open(options.method, options.url, true);
            Object.keys(options.headers).forEach((key) => {
                xmlhttp.setRequestHeader(key, options.headers[key]);
            });
            xmlhttp.onreadystatechange = function() {
                if (callback && xmlhttp.readyState == 4 && xmlhttp.status == 200 && xmlhttp.responseText) {
                    try {
                        const json = JSON.parse(xmlhttp.responseText)
                        callback(null, null, json)
                    }
                    catch (err) {
                        console.error("parsing json ERROR", err)
                        callback(err, null)
                    }
                }
            };
            if (options.method === 'POST') {
                xmlhttp.send(JSON.stringify(options.data));
            }
            else {
                xmlhttp.send(null);
            }
        }
        else {
            axios(
                {
                  url: options.url,
                  method: options.method,
                  data: options.data,
                  headers: options.headers
                })
              .then(function (response) {
                if (log) {console.log("response.status:", response.status);}
                // if (log) {console.log("response.data:", response.data);}
                if (callback) {
                    callback(null, response.headers, response.data);
                }
              })
              .catch(function (error) {
                console.error("Axios call error:", error);
                if (callback) {
                    callback(error, null, null);
                }
              });

            // request(
            //     {
            //       url: options.url,
            //       headers: options.headers,
            //       json: options.json,
            //       method: options.method
            //     },
            //     function(err, res, resbody) {
            //       if (log) {
            //         console.log("** For url:", options.url);
            //         console.log("** Options:", options);
            //         console.log("** Err:", err);
            //         console.log("** Response headers:\n", res.headers);
            //         console.log("** Response body:\n", res.body);
            //       }
            //       if (callback) {
            //         callback(err, res, resbody);
            //       }
            //     }
            // );
        }
        
    }

    connect(user_id, jwt, callback) {
        if (this.tokenProvider) {
            this._connectWithTokenProvider(user_id, jwt, callback);
            return;
        }
        this.user_id = user_id;
        // console.log("userid:", this.user_id)
        this.jwt = jwt
        if (this.log) {
            console.log("connecting user_id:", user_id)
            // never print the token
        }
        
        if (this.client) {
            this.client.end()
        }
        this.presence_topic = 'apps/tilechat/users/' + this.user_id + '/presence/' + this.client_id
        let options = {
            keepalive: 10,
            // protocolId: 'MQTT',
            // protocolVersion: 4,
            // clean: true,
            reconnectPeriod: 1000,
            // connectTimeout: 30 * 1000,
            will: {
                topic: this.presence_topic,
                payload: '{"disconnected":true}',
                qos: 1,
                retain: false
            },
            clientId: this.client_id,
            username: 'JWT',
            password: jwt,
            rejectUnauthorized: false
        }
        if (this.log) {console.log("starting mqtt connection with LWT on:", this.presence_topic, this.endpoint)}
        // client = mqtt.connect('mqtt://127.0.0.1:15675/ws',options)
        //console.log("starting mqtt connection with LWT on:", this.presence_topic, this.endpoint)
        this.client = Chat21Client.mqttConnect(this.endpoint,options)
        
        this.client.on('connect', // TODO if token is wrong it must reply with an error!
            () => {
                if (this.log) {
                    console.log("Chat client connected. this.connected:" + this.connected)
                }
                if (!this.connected) {
                    if (this.log) {console.log("Chat client first connection for:" + user_id)}
                    this.connected = true
                    callback();
                    this.start( () => {
                        // callback();
                    });
                }
                this.client.publish(
                    this.presence_topic,
                    JSON.stringify({connected: true}),
                    null, (err) => {
                        if (err) {
                            console.error("Error con presence publish:", err);
                        }
                    }
                );
            }
        );
        this.client.on('error',
            (error) => {
                console.error("Chat client error event", error);
            }
        );
    }

    onDisconnect(callback){
        if (this.tokenProvider) {
            // provider mode: the client reports 'close' (an unplanned drop) and 'refused' itself
            this._disconnectCallback = callback;
            return;
        }
        this.client.on('reconnect',
            () => {
                if (this.log) {console.log("Chat client reconnect event");}
                // callback('reconnect')
            }
        );
        this.client.on('close',
            () => {
                this.connected = false
                if (this.log) {console.log("Chat client close event");}
                callback('close')
            }
        );
        this.client.on('offline',
            () => {
                if (this.log) {console.log("Chat client offline event");}
                // callback('offline')
            }
        );
    }

    ImHere() {
        if (this.client) {
            this.client.publish(
                this.presence_topic,
                JSON.stringify({connected: true}),
                null, (err) => {
                    if (err) {
                        console.error("Error on presence publish:", err);
                    }
                }
            );
        }
    }

    close(callback) {
        if (this.tokenProvider) {
            this._closeWithTokenProvider(callback);
            return;
        }
        if (this.topic_inbox) {
            this.client.unsubscribe(this.topic_inbox, (err)  => {
                if (this.log) {console.log("unsubscribed from", this.topic_inbox);}
                this.client.end(() => {
                    this._resetAfterClose();
                    if (callback) {
                        callback();
                    }
                })
            });
        }
    }

    _resetAfterClose() {
        this.connected = false
        // reset all subscriptions
        this.onConversationAddedCallbacks = new Map();
        this.onConversationUpdatedCallbacks = new Map();
        this.onConversationDeletedCallbacks = new Map();
        this.onArchivedConversationAddedCallbacks = new Map();
        this.onArchivedConversationDeletedCallbacks = new Map();
        this.onMessageAddedCallbacks = new Map();
        this.onMessageUpdatedCallbacks = new Map();
        this.onGroupUpdatedCallbacks = new Map();
        this.callbackHandlers = new Map();
        this.on_message_handler = null
        this.topic_inbox = null;
    }

    /** REST Authorization: "Bearer <latest provider token>" in provider mode, today's raw token otherwise. */
    authorization() {
        return this.tokenProvider ? 'Bearer ' + this.jwt : this.jwt;
    }

    // ******************** token-provider mode (keycloak) ********************
    //
    // setTokenProvider(provider) switches the client to provider mode; provider: () => Promise<string>
    // resolves the current raw JWT (no "Bearer "). Call it before connect(). In provider mode:
    // - connect() uses reconnectPeriod 0 (mqtt.js never reconnects by itself), clean:false and the
    //   client_id of this Chat21Client instance: stable across its reconnects, new for every page load
    //   and for another identity (a persistent session: the broker queues messages across a reconnect;
    //   a session queue left behind lives until the broker's MQTT session expiry);
    // - on every close not caused by close(), wait min(1 s * 2^n, 30 s) (n = consecutive failures),
    //   ask the provider for a token and reconnect with it; a connect resets n and re-subscribes;
    // - the inbox is subscribed at QoS 1 (PROVIDER_INBOX_QOS): what the broker handed to a closing connection
    //   unacknowledged is redelivered on the next one; a redelivered copy of a message already handled is dropped;
    // - at the token's exp - 30 s, a planned refresh: new token, end(false) (DISCONNECT: the broker
    //   does not publish the will, no presence flicker), reconnect with the new token;
    // - the planned refresh time does not trust the browser clock alone (minutes off would refresh in a loop,
    //   or after the broker closed at exp): see refreshDelayMs(); never sooner than 5 s after a connect. A
    //   DISCONNECT that does not complete within 2 s is ended by closing the socket, then the reconnect runs;
    // - 3 closes in a row within 2 s of a subscribe/publish are scope refusals: stop, and call the
    //   onDisconnect callback with 'refused'; so do 3 CONNACK refusals (rc 4 / 5) with no successful
    //   connect between (a network failure, with no CONNACK, keeps backing off). An unplanned drop
    //   calls it with 'close', as today;
    // - REST calls send "Bearer <latest token>".
    // close() (logout, identity switch) cancels the pending reconnect, the refresh timer and any
    // provider promise in flight, and always calls back exactly once (also after a drop).
    // setTokenProvider(null) returns to today's behaviour.

    setTokenProvider(provider) {
        this._stopTokenProviderWork();
        this.tokenProvider = typeof provider === 'function' ? provider : null;
        this._reconnectFailures = 0;
        this._scopeRefusals = 0;
        this._connackRefusals = 0;
    }

    _stopTokenProviderWork() {
        this._providerEpoch++;
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = null;
        clearTimeout(this._refreshTimer);
        this._refreshTimer = null;
        clearTimeout(this._refreshEndTimer);
        this._refreshEndTimer = null;
        this._refreshing = false;
    }

    _isCurrent(client, epoch) {
        return epoch === this._providerEpoch && client === this.client;
    }

    _connectWithTokenProvider(user_id, jwt, callback) {
        this._stopTokenProviderWork();
        const epoch = this._providerEpoch;
        if (this._providerUserId && this._providerUserId !== user_id) {
            // another identity: never resume the previous user's persistent session
            this.client_id = this.uuidv4();
        }
        this._providerUserId = user_id;
        this.user_id = user_id;
        this.jwt = jwt;
        this._noteTokenReceived();
        this._connectCallback = callback;
        this._reconnectFailures = 0;
        this._scopeRefusals = 0;
        this._connackRefusals = 0;
        this._lastScopedOpAt = 0;
        this.connected = false;
        // a new mqtt client: subscribe and attach the message handler on it (start())
        this.on_message_handler = null;
        this.topic_inbox = null;
        this._handledInbox.clear();
        if (this.log) {
            console.log("connecting user_id:", user_id, "(token provider mode)");
        }
        if (this.client) {
            this.client.end();
        }
        this.presence_topic = 'apps/tilechat/users/' + this.user_id + '/presence/' + this.client_id
        const options = {
            keepalive: 10,
            reconnectPeriod: 0,
            clean: false,
            will: {
                topic: this.presence_topic,
                payload: '{"disconnected":true}',
                qos: 1,
                retain: false
            },
            clientId: this.client_id,
            username: 'JWT',
            password: jwt,
            rejectUnauthorized: false
        }
        const client = Chat21Client.mqttConnect(this.endpoint, options);
        this.client = client;
        client.on('connect', () => this._onTokenProviderConnect(client, epoch));
        client.on('close', () => this._onTokenProviderClose(client, epoch));
        client.on('packetsend', (packet) => {
            if (packet && (packet.cmd === 'subscribe' || packet.cmd === 'publish')) {
                this._lastScopedOpAt = Date.now();
            }
        });
        client.on('error', (error) => {
            console.error("Chat client error event", error);
            if (this._isCurrent(client, epoch) && error && CONNACK_REFUSAL_CODES.indexOf(error.code) !== -1) {
                // the broker refused the CONNECT (token rejected); the close that follows counts it
                this._connackRefusals++;
            }
        });
    }

    _onTokenProviderConnect(client, epoch) {
        if (!this._isCurrent(client, epoch)) {
            return;
        }
        this._reconnectFailures = 0;
        this._connackRefusals = 0;
        this._refreshing = false;
        this._scheduleTokenRefresh(epoch);
        if (this.on_message_handler && this.topic_inbox) {
            // reconnected: subscribe again, as on the first connection
            this._subscribeInbox(client, (err) => {
                if (err) {
                    console.error("An error occurred while re-subscribing user", this.user_id, "on topic:", this.topic_inbox, "Error:", err);
                }
            });
        }
        if (!this.connected) {
            if (this.log) {console.log("Chat client connected (token provider mode) for:" + this.user_id)}
            this.connected = true;
            if (this._connectCallback) {
                this._connectCallback();
            }
            this.start(() => { });
        }
        client.publish(
            this.presence_topic,
            JSON.stringify({connected: true}),
            null, (err) => {
                if (err) {
                    console.error("Error on presence publish:", err);
                }
            }
        );
    }

    _onTokenProviderClose(client, epoch) {
        if (!this._isCurrent(client, epoch)) {
            return;
        }
        clearTimeout(this._refreshTimer);
        this._refreshTimer = null;
        if (this._refreshing) {
            // the close of our own DISCONNECT: the planned refresh reconnects
            this._refreshing = false;
            return;
        }
        const refusal = this._lastScopedOpAt > 0 && Date.now() - this._lastScopedOpAt <= SCOPE_REFUSAL_WINDOW_MS;
        this._scopeRefusals = refusal ? this._scopeRefusals + 1 : 0;
        const wasConnected = this.connected;
        this.connected = false;
        if (this._connackRefusals >= CONNACK_REFUSAL_LIMIT || this._scopeRefusals >= SCOPE_REFUSAL_LIMIT) {
            console.warn("Chat client: the broker refused the token " + (this._connackRefusals >= CONNACK_REFUSAL_LIMIT ? "at CONNECT" : "scope") + " repeatedly, not reconnecting");
            this._stopTokenProviderWork();
            if (this._disconnectCallback) {
                this._disconnectCallback(CLOSE_REASON_REFUSED);
            }
            return;
        }
        if (wasConnected) {
            if (this.log) {console.log("Chat client close event (token provider mode)");}
            if (this._disconnectCallback) {
                this._disconnectCallback(CLOSE_REASON_CLOSE);
            }
        }
        this._scheduleReconnect(epoch);
    }

    _scheduleReconnect(epoch) {
        const delay = Math.min(RECONNECT_BASE_MS * Math.pow(2, this._reconnectFailures), RECONNECT_MAX_MS);
        this._reconnectFailures++;
        if (this.log) {console.log("Chat client: reconnecting in", delay, "ms");}
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = setTimeout(() => {
            this._reconnectTimer = null;
            this._withFreshToken(epoch, (token) => {
                const client = this.client;
                client.options.password = token;
                client.reconnect();
            }, () => {
                // no token: one more failed attempt
                this._scheduleReconnect(epoch);
            });
        }, delay);
    }

    /** this.jwt was just received (connect or provider): remember when, and its age by the browser clock. */
    _noteTokenReceived() {
        if (this.jwt === this._receivedJwt) {
            return; // the same token again: its first receipt counts
        }
        const now = Date.now();
        this._receivedJwt = this.jwt;
        this._tokenReceivedAt = now;
        const claims = tokenClaims(this.jwt);
        if (claims && typeof claims.iat === 'number') {
            this._clockSamples.push(now - claims.iat * 1000);
            if (this._clockSamples.length > CLOCK_SKEW_SAMPLES) {
                this._clockSamples.shift();
            }
        }
    }

    /**
     * Browser clock minus the token issuer's clock, estimated from the last new tokens: a token's age at receipt by
     * the browser clock is its real age plus this offset, so the smallest one is the best estimate. One token cannot
     * tell an offset from a token handed out late (cached, or renewed early), so: 0 with fewer than 2 tokens, and 0
     * within CLOCK_SKEW_TOLERANCE_MS (on a correct clock the refresh stays at exp - 30 s by the browser clock).
     */
    _clockOffsetMs() {
        if (this._clockSamples.length < 2) {
            return 0;
        }
        const offset = Math.min.apply(null, this._clockSamples);
        return Math.abs(offset) > CLOCK_SKEW_TOLERANCE_MS ? offset : 0;
    }

    _scheduleTokenRefresh(epoch) {
        clearTimeout(this._refreshTimer);
        this._refreshTimer = null;
        const delay = refreshDelayMs(this.jwt, this._tokenReceivedAt, this._clockOffsetMs());
        if (delay === null) {
            return;
        }
        this._refreshTimer = setTimeout(() => {
            this._refreshTimer = null;
            this._plannedRefresh(epoch);
        }, delay);
    }

    _plannedRefresh(epoch) {
        if (!this.client || !this.client.connected) {
            return; // a close is being handled: its reconnect gets a fresh token
        }
        this._withFreshToken(epoch, (token, previous) => {
            const client = this.client;
            if (token === previous || !client.connected) {
                // no newer token yet: the broker closes at exp, and that close reconnects
                return;
            }
            if (this.log) {console.log("Chat client: planned token refresh");}
            this._refreshing = true;
            client.options.password = token;
            // DISCONNECT (no will, so no presence flicker), then reconnect once the end is complete;
            // a close() / connect() meanwhile cancels the reconnect
            let ended = false;
            const reconnectOnce = () => {
                if (ended) {
                    return;
                }
                ended = true;
                clearTimeout(this._refreshEndTimer);
                this._refreshEndTimer = null;
                if (this._isCurrent(client, epoch)) {
                    client.reconnect();
                }
            };
            clearTimeout(this._refreshEndTimer);
            this._refreshEndTimer = setTimeout(() => {
                // the DISCONNECT did not complete (a half-dead socket): closing the socket completes the end, and mqtt.js
                // runs the reconnect asked here once it is complete
                this._refreshEndTimer = null;
                if (ended || !this._isCurrent(client, epoch)) {
                    return;
                }
                ended = true;
                console.warn("Chat client: the planned refresh's DISCONNECT did not complete, closing the socket");
                if (client.stream && typeof client.stream.destroy === 'function') {
                    client.stream.destroy();
                }
                client.reconnect();
            }, CLOSE_TIMEOUT_MS);
            client.end(false, reconnectOnce);
        }, () => {
            // no token now: the close at exp reconnects with backoff
        });
    }

    /** provider() → token; drops the result when close() / connect() / setTokenProvider() ran meanwhile. */
    _withFreshToken(epoch, onToken, onError) {
        const provider = this.tokenProvider;
        if (!provider) {
            return;
        }
        let pending;
        try {
            pending = Promise.resolve(provider());
        } catch (e) {
            pending = Promise.reject(e);
        }
        pending.then((token) => {
            if (epoch !== this._providerEpoch) {
                return;
            }
            if (typeof token !== 'string' || !token) {
                onError();
                return;
            }
            const previous = this.jwt;
            this.jwt = token;
            this._noteTokenReceived();
            onToken(token, previous);
        }, (error) => {
            if (epoch !== this._providerEpoch) {
                return;
            }
            // never log the error object: it may carry request details
            console.warn("Chat client: no token from the provider", error && error.code);
            onError();
        });
    }

    _closeWithTokenProvider(callback) {
        this._stopTokenProviderWork();
        const client = this.client;
        let done = false;
        let timeout = null;
        // exactly once, whatever happens to the connection meanwhile
        const finish = () => {
            if (done) {
                return;
            }
            done = true;
            clearTimeout(timeout);
            this._resetAfterClose();
            if (callback) {
                callback();
            }
        };
        if (!client) {
            finish();
            return;
        }
        if (!this.topic_inbox || !client.connected) {
            // dropped, reconnecting or never connected: mqtt.js would never call end()'s callback for a
            // stream that is already closed, and an unsubscribe would never be acknowledged
            client.end(true);
            finish();
            return;
        }
        const topic = this.topic_inbox;
        timeout = setTimeout(() => {
            // no UNSUBSCRIBE ack / DISCONNECT completion in time (the link dropped mid-way)
            client.end(true);
            finish();
        }, CLOSE_TIMEOUT_MS);
        client.unsubscribe(topic, (err) => {
            if (done) {
                return;
            }
            if (this.log) {console.log("unsubscribed from", topic);}
            if (err || !client.connected) {
                // the connection closed before the ack
                client.end(true);
                finish();
                return;
            }
            client.end(() => finish());
        });
    }

    uuidv4() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
          var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
          return v.toString(16);
        });
    }
}

/** The token's payload claims, read without verification; null when unreadable. */
function tokenClaims(jwt) {
    try {
        const part = String(jwt).split('.')[1];
        if (!part) {
            return null;
        }
        let b64 = part.replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) {
            b64 += '=';
        }
        const payload = JSON.parse(atob(b64));
        return payload && typeof payload === 'object' ? payload : null;
    } catch (e) {
        return null;
    }
}

/**
 * ms until the planned refresh of jwt (its exp - TOKEN_REFRESH_MARGIN_MS); null without an exp. Not the browser
 * clock alone: one minutes fast would refresh again right after every refresh (a loop of token grants and
 * reconnects), one minutes slow would refresh after the broker already closed the connection at exp.
 * - time left = exp - (now - clockOffsetMs): exp is on the issuer's clock, now is corrected by the estimated
 *   offset (0 unless measured, see _clockOffsetMs);
 * - never more than the token's own lifetime (exp - iat) counted from when it was received (a slow clock);
 * - never less than MIN_REFRESH_DELAY_MS, whatever the token (a tiny lifetime, an exp already past);
 * - without iat: the browser clock, and the minimum.
 */
function refreshDelayMs(jwt, receivedAt, clockOffsetMs) {
    const claims = tokenClaims(jwt);
    if (!claims || typeof claims.exp !== 'number') {
        return null;
    }
    const now = Date.now();
    let left = claims.exp * 1000 - (now - clockOffsetMs);
    if (typeof claims.iat === 'number' && claims.exp > claims.iat && receivedAt > 0) {
        left = Math.min(left, (claims.exp - claims.iat) * 1000 - (now - receivedAt));
    }
    return Math.min(MAX_TIMER_DELAY_MS, Math.max(MIN_REFRESH_DELAY_MS, left - TOKEN_REFRESH_MARGIN_MS));
}

function isBrowser() {
    return true;
    // return false;
}

export { Chat21Client }; // Browser
// module.exports = { Chat21Client };