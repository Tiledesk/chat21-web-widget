import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ElementRef, Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

// services
import { Globals, toVoiceIdleTimeout, toVoiceLayout } from '../utils/globals';
import { convertColorToRGBA, detectIfIsMobile, getImageUrlThumb, getParameterByName, stringToBoolean, stringToNumber } from '../utils/utils';

import { AppStorageService } from '../../chat21-core/providers/abstract/app-storage.service';
import { LoggerService } from '../../chat21-core/providers/abstract/logger.service';
import { LoggerInstance } from '../../chat21-core/providers/logger/loggerInstance';
import { ensureAccessibleTextColor, invertColor, isAllowedUrlInText, isJsonArray, normalizeColorToHex } from '../../chat21-core/utils/utils';
import { AppConfigService } from './app-config.service';
import { ThemeService, replaceLegacyDefaultColors } from './theme.service';
import { LOCALSTORAGE_KEYS } from '../utils/constants';


@Injectable()
export class GlobalSettingsService {
    globals: Globals;
    el: ElementRef;
    obsSettingsService: BehaviorSubject<boolean>;
    private logger: LoggerService = LoggerInstance.getInstance()

    constructor(
        public http: HttpClient,
        private appStorageService: AppStorageService,
        // private settingsService: SettingsService,
        public appConfigService: AppConfigService
    ) {
        this.obsSettingsService = new BehaviorSubject<boolean>(null);
    }

    /**
     * load paramiters
     * 0 - imposto globals con i valori di default
     * 1 - imposto il projectId
     * 2 - recupero i parametri principali dal settings: projectid, persistence, userToken, userId, filterByRequester
     * 3 - recupero i parametri dal server
     * 4 - attendo la risposta del server e richiamo setParameters per il settaggio dei parametri
     */
    initWidgetParamiters(globals: Globals, el: ElementRef) {
        const that = this;
        this.globals = globals;
        this.el = el;
        // ------------------------------- //
        /**
        * SETTING LOCAL DEFAULT:
        * set the default globals parameters
        */
        this.globals.initDefafultParameters();

        /** SET PROJECT ID */
        let projectid: string;
        try {
            projectid = this.setProjectId();
        } catch (error) {
            this.logger.error('[GLOBAL-SET] > Error :' + error);
            return;
        }

        /** SET main Paramiters */
        this.setMainParametersFromSettings(globals);

        /**SET TENANT parameter */
        this.globals.tenant = this.appConfigService.getConfig().firebaseConfig.tenant
        /**SET LOGLEVEL parameter */
        this.globals.logLevel = this.appConfigService.getConfig().logLevel
        /**SET PERSISTENCE parameter */
        this.globals.persistence = this.appConfigService.getConfig().authPersistence
        /**SET CLOSE CHAT IN CONVERSATION parameter */
        this.globals.closeChatInConversation = stringToBoolean(this.appConfigService.getConfig().closeChatInConversation);

        // ------------------------------- //
        /** LOAD PARAMETERS FROM SERVER
         * load parameters from server
         * set parameters in globals
        */
        // const projectid = globals.projectid;
        this.getProjectParametersById(projectid).subscribe({
            next: (response) => {
                const project = response['project'];
                if (project) {
                    that.globals.project.initialize(
                        project['id'],
                        project['activeOperatingHours'],
                        project['channels'],
                        project['name'],
                        project['createdAt'],
                        project['createdBy'],
                        project['isActiveSubscription'],
                        project['profile'],
                        project['agents'],
                        project['trialDays'],
                        project['type'],
                        project['status'],
                        project['trialDaysLeft'],
                        project['trialExpired'],
                        project['updatedAt'],
                        project['settings'],
                        project['versions']
                    );
                }
                // console.log('globals.project ----------------->', that.globals.project);
                that.setParameters(response);
            },
            error: () => {
                // console.log('2 - ::getProjectParametersById', error);
                that.setParameters(null);
            },
        });

    }

    /** SET PROGECTID **
     * set projectId with the following order:
     * 1 - get projectId from settings
     * 2 - get projectId from attributeHtml
     * 3 - get projectId from UrlParameters
    */
    setProjectId() {
        // get projectid for settings//
        try {
            const projectid = this.globals.windowContext['tiledeskSettings']['projectid'];
            if (projectid) { this.globals.projectid = projectid; }
            // this.globals.setParameter('projectid', projectid);
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setProjectId 1 > Error :' + error);
        }

        // get projectid for attributeHtml//
        try {
            const projectid = this.el.nativeElement.getAttribute('projectid');
            if (projectid) { this.globals.projectid = projectid; }
            // this.globals.setParameter('projectid', projectid);
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setProjectId 2 > Error :' + error);
        }

        // get projectid for UrlParameters//
        try {
            const projectid = getParameterByName(this.globals.windowContext, 'tiledesk_projectid');
            if (projectid) { this.globals.projectid = projectid; }
            // this.globals.setParameter('projectid', projectid);
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setProjectId 3 > Error :' + error);
        }

        // this.logger.debug('[GLOBAL-SET] setProjectId projectid: ', this.globals.projectid);
        return this.globals.projectid;
    }

    /**
     * 1: get Project Id From Settings
     * recupero i parametri principali dal settings:
     * projectid
     * persistence
     * filterByRequester
     * userToken
     * userId
     * ...
     */
    // https://www.davidbcalhoun.com/2011/checking-for-undefined-null-and-empty-variables-in-javascript/
    setMainParametersFromSettings(globals: Globals) {
        let tiledeskSettings: any;
        try {
            const baseLocation = this.globals.windowContext['tiledesk'].getBaseLocation();
            this.logger.debug('[GLOBAL-SET] 1 > baseLocation: ', baseLocation);
            if (typeof baseLocation !== 'undefined') { this.globals.baseLocation = baseLocation; }
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setMainParametersFromSettings baseLocation > Error :', error);
        }
        try {
            tiledeskSettings = this.globals.windowContext['tiledeskSettings'];
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setMainParametersFromSettings tiledeskSettings > Error :', error);
        }
        try {
            const persistence = tiledeskSettings['persistence'];
            if (typeof persistence !== 'undefined') { this.globals.persistence = persistence; }
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setMainParametersFromSettings persistence > Error :', error);
        }
        // try {
        //     const userToken = tiledeskSettings['userToken'];
        //     if (typeof userToken !== 'undefined') { this.globals.userToken = userToken; }
        // } catch (error) {
        //     this.logger.error('[GLOBAL-SET] setMainParametersFromSettings userToken > Error :', error);
        // }
        // try {
        //     const userId = tiledeskSettings['userId'];
        //     if (typeof userId !== 'undefined') { this.globals.userId = userId; }
        // } catch (error) {
        //     this.logger.error('[GLOBAL-SET] setMainParametersFromSettings userId > Error :', error);
        // }
        try {
            const filterByRequester = tiledeskSettings['filterByRequester'];
            this.logger.debug('[GLOBAL-SET] setMainParametersFromSettings  > filterByRequester: ', filterByRequester);
            if (typeof filterByRequester !== 'undefined') { this.globals.filterByRequester = (filterByRequester === true) ? true : false; }
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setMainParametersFromSettings filterByRequester > Error :', error);
        }

        try {
            const departmentID = tiledeskSettings['departmentID'];
            if (typeof departmentID !== 'undefined') { this.globals.departmentID = departmentID; }
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setMainParametersFromSettings departmentID > Error :', error);
        }

        try {
            const showAllConversations = tiledeskSettings['showAllConversations'];
            // tslint:disable-next-line:max-line-length
            if (typeof showAllConversations !== 'undefined') { this.globals.showAllConversations = (showAllConversations === true) ? true : false; }
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setMainParametersFromSettings showAllConversations > Error :', error);
        }


        // try {
        //     const privacyField = tiledeskSettings['privacyField'];
        //     if (typeof privacyField !== 'undefined') { this.globals.privacyField = privacyField; }
        // } catch (error) {
        //     this.logger.error('[GLOBAL-SET] setMainParametersFromSettings privacyField > Error :', error);
        // }


        // -------------------------------------- //
        // const windowContext = globals.windowContext;
        // if (!windowContext['tiledesk']) {
        //     // mi trovo in una pg index senza iframe
        //     return;
        // } else {
        //     // mi trovo in una pg con iframe
        //     const baseLocation =  windowContext['tiledesk'].getBaseLocation();
        //     if (baseLocation !== undefined) {
        //         globals.baseLocation = baseLocation;
        //     }
        // }

        // let TEMP: any;
        // const tiledeskSettings = windowContext['tiledeskSettings'];
        // TEMP = tiledeskSettings['projectid'];
        // if (TEMP !== undefined) {
        //     globals.projectid = TEMP;
        // }
        // TEMP = tiledeskSettings['persistence'];
        // // this.logger.debug('[GLOBAL-SET] setMainParametersFromSettings - persistence:: ', TEMP);
        // if (TEMP !== undefined) {
        //     globals.persistence = TEMP;
        //     // globals.setParameter('persistence', TEMP);
        // }
        // TEMP = tiledeskSettings['userToken'];
        // // this.logger.debug('[GLOBAL-SET] setMainParametersFromSettings - userToken:: ', TEMP);
        // if (TEMP !== undefined) {
        //     globals.userToken = TEMP;
        //     // globals.setParameter('userToken', TEMP);
        // }
        // TEMP = tiledeskSettings['userId'];
        // // this.logger.debug('[GLOBAL-SET] setMainParametersFromSettings - userId:: ', TEMP);
        // if (TEMP !== undefined) {
        //     globals.userId = TEMP;
        //     // globals.setParameter('userId', TEMP);
        // }
        // TEMP = tiledeskSettings['filterByRequester'];
        // // this.logger.debug('[GLOBAL-SET] setMainParametersFromSettings - filterByRequester:: ', TEMP);
        // if (TEMP !== undefined) {
        //     globals.filterByRequester = (TEMP === false) ? false : true;
        //     // globals.setParameter('filterByRequester', (TEMP === false) ? false : true);
        // }
        // TEMP = tiledeskSettings['isLogEnabled'];
        // // this.logger.debug('[GLOBAL-SET] setMainParametersFromSettings - isLogEnabled:: ', TEMP);
        // if (TEMP !== undefined) {
        //     globals.isLogEnabled = (TEMP === false) ? false : true;
        //     // globals.setParameter('isLogEnabled', (TEMP === false) ? false : true);
        // }
    }

    /**
     *
     */
    // setProjectIdAndPrimaryParametersFromEl(el: ElementRef, globals: Globals) {
    //     // https://stackoverflow.com/questions/45732346/externally-pass-values-to-an-angular-application
    //     let TEMP: any;
    //     TEMP = el.nativeElement.getAttribute('projectid');
    //     if (TEMP !== null) {
    //         globals.projectid = TEMP;
    //     }
    // }

    /**
     * 2: getProjectParametersByIdFromServer
     * recupero i parametri dal server
    */
    // getProjectParametersById(globals: Globals, el: ElementRef) {
    //     const that = this;
    //     return new Promise((res, rej) => {
    //         const id = globals.projectid;
    //         this.settingsService.getProjectParametersById(id)
    //         .subscribe(response => {
    //             res(response);
    //         },
    //         errMsg => {
    //             that.logger.error('[GLOBAL-SET] getProjectParametersById --> http ERROR MESSAGE', errMsg);
    //             rej(errMsg);
    //         },
    //         () => {
    //             that.logger.debug('[GLOBAL-SET] getProjectParametersById --> API ERROR NESSUNO');
    //             rej('NULL');
    //         });
    //     });
    // }

    /**
     * 3: setParameters
     * imposto i parametri secondo il seguente ordine:
     * A: se il server ha restituito dei parametri imposto i parametri in global
     * B: imposto i parametri recuperati da settings in global
     * C: imposto i parametri recuperati da attributes html in global
     * D: imposto i parametri recuperati da url parameters in global
     * E: imposto i parametri recuperati dallo storage in global
    */
    setParameters(response: any ) {
        this.logger.debug('[GLOBAL-SET] ***** setParameters ***** ', response)
        if (response !== null) {
            this.setVariablesFromService(this.globals, response);
        }
        /** set button colors */
        this.setButtonColors();
        // Detect mobile before loading persisted values so storage policies can depend on it.
        this.globals.setParameter('isMobile', detectIfIsMobile(this.globals.windowContext));

        this.setVariableFromStorage(this.globals);
        this.setVariablesFromSettings(this.globals);
        this.setVariablesFromAttributeHtml(this.globals, this.el);
        this.setVariablesFromUrlParameters(this.globals);
        /** embed: turns on existing settings, after every source (storage, settings, attributes, url) */
        this.applyEmbed(this.globals);
        
        this.setDepartmentFromExternal();
        /** old default colors (before the redesign) still sent by some projects -> the new defaults */
        replaceLegacyDefaultColors(this.globals);
        /** set color with gradient from theme's colors */
        this.globals.setColorWithGradient();
        /** set css iframe from parameters */
        this.setCssIframe();
        /** set main style */
        this.setStyle();
        /** external CSS override: last stylesheet in document head (max cascade priority vs bundle) */
        this.applyCustomCssOverrideFromGlobals();
        this.obsSettingsService.next(true);
    }

    private setButtonColors() {
        this.logger.debug('[GLOBAL-SET] ***** END SET PARAMETERS *****', this.globals);
        const bubbleSentBackground = this.globals?.bubbleSentBackground;
        const buttonBackgroundColor = this.globals?.buttonBackgroundColor;

            this.globals.buttonTextColor = ensureAccessibleTextColor(buttonBackgroundColor, bubbleSentBackground);    
            this.globals.buttonHoverTextColor = ensureAccessibleTextColor(bubbleSentBackground, buttonBackgroundColor);    
        
    }

    /**
     * Embed mode (widget inside a page area or an iframe): opens straight into a conversation, without the
     * conversation header and without "Powered by", full size, always open. Only existing settings are
     * changed; with embed off nothing changes.
     * poweredBy is set only by the project/brand (setVariablesFromService), before this method.
     */
    applyEmbed(globals: Globals) {
        if (globals.embed !== true) {
            return;
        }
        globals.singleConversation = true;
        globals.hideHeaderConversation = true;
        globals.fullscreenMode = true;
        globals.onPageChangeVisibilityDesktop = 'open';
        globals.onPageChangeVisibilityMobile = 'open';
        globals.poweredBy = '';
    }

    /**
     *
     */
    setCssIframe() {
        this.globals.setParameter('isMobile', detectIfIsMobile(this.globals.windowContext));
        // tslint:disable-next-line:max-line-length
        // this.logger.debug('[GLOBAL-SET] ***** setCssIframe *****', this.globals.windowContext.document.getElementById('tiledeskdiv'));
        const divTiledeskiframe = this.globals.windowContext.document.getElementById('tiledeskdiv');
        if (!divTiledeskiframe) {
            return;
        }
        let marginX;
        if (this.globals.align === 'left') {
            divTiledeskiframe.classList.add('align-left');
            this.globals.isMobile? marginX= this.globals.mobileMarginX : marginX = this.globals.marginX
            divTiledeskiframe.style.left =  marginX;
        } else {
            divTiledeskiframe.classList.add('align-right');
            this.globals.isMobile? marginX= this.globals.mobileMarginX: marginX = this.globals.marginX
            divTiledeskiframe.style.right =  marginX;
        }
        
        if (this.globals.isMobile) {
            divTiledeskiframe.style.bottom =  this.globals.mobileMarginY
        } else {
            divTiledeskiframe.style.bottom =  this.globals.marginY;
        }
        // bottom margin for the open panel height in iframe-style.css (window height - margin - 30px):
        // only a valid px value, otherwise the CSS default (20px)
        const marginY = this.globals.isMobile ? this.globals.mobileMarginY : this.globals.marginY;
        if (typeof marginY === 'string' && /^\d+(\.\d+)?px$/.test(marginY.trim())) {
            divTiledeskiframe.style.setProperty('--tiledesk-margin-y', marginY.trim());
        } else {
            divTiledeskiframe.style.removeProperty('--tiledesk-margin-y');
        }
        // console.log('this.globals.fullscreenMode' + this.globals.fullscreenMode);
        if (this.globals.fullscreenMode === true) {
            divTiledeskiframe.style.left = 0;
            divTiledeskiframe.style.right = 0;
            divTiledeskiframe.style.top = 0;
            divTiledeskiframe.style.bottom = 0;
            divTiledeskiframe.style.width = '100%';
            divTiledeskiframe.style.height = '100%';
            divTiledeskiframe.style.maxHeight = 'none';
            divTiledeskiframe.style.maxWidth = 'none';
            // divTiledeskiframe.classList.add('fullscreen')
            divTiledeskiframe.classList.remove('min-size')
            divTiledeskiframe.classList.remove('max-size')
            divTiledeskiframe.classList.remove('top-size')

        }
    }

    setStyle(){

        /** load custom FONT */
        if(this.globals.fontFamily && this.globals.fontFamilySource){
            this.loadFont(this.globals.fontFamily, this.globals.fontFamilySource)
        }
    }
    loadFont(family: string, href: string,) {
        const mainFont = family.split(",")[0].replace(/['"]/g, "").trim(); // es. "Montserrat"

        if (document.querySelector(`link[data-font='${mainFont}']`)) {
            return;
        }

        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-font', mainFont); // marker pulito
        document.head.appendChild(link);

        document.documentElement.style.setProperty('--font-family', family);
    }

    /**
     * Loads `globals.cssSource` (set only from tiledeskSettings) as the last stylesheet in head
     * so rules with the same specificity override local / bundled CSS.
     */
    private applyCustomCssOverrideFromGlobals(): void {
        // same id ThemeService looks for, to keep its tokens before this stylesheet
        const id = ThemeService.CUSTOMER_CSS_ID;
        document.getElementById(id)?.remove();

        const href = (this.globals.cssSource || '').trim();
        console.log('href', href);
        if (!href) {
            return;
        }

        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-tiledesk-css-override', 'true');
        document.head.appendChild(link);
    }
    /**
     * A: setVariablesFromService
     */
    setVariablesFromService(globals: Globals, response: any) {
        this.logger.debug('[GLOBAL-SET] > setVariablesFromService :' , response);
        this.globals = globals;
        // DEPARTMENTS
        try {
            const departments = response.departments;
            // console.log('---->departments', response.departments);
            if (typeof departments !== 'undefined') {
                // globals.setParameter('departments', response.departments);
                this.initDepartments(departments);
            }
        } catch (error) {
            this.initDepartments(null);
            this.logger.error('[GLOBAL-SET] setVariablesFromService > Error is departments: ', error);
        }

        // BOTS_RULES
        try{
            const botsRules = response.botsRules
            if (typeof botsRules !== 'undefined') {
                this.logger.debug('[GLOBAL-SET] setVariablesFromService > botsRules ::::', botsRules);
                this.globals.botsRules = botsRules
            }
        }catch(error){
            this.logger.error('[GLOBAL-SET] setVariablesFromService > Error is botsRules: ', error);
        }
        

        // AVAILABLE AGENTS
        try {
            const user_available = response.user_available;
            if (typeof user_available !== 'undefined') {
                this.logger.debug('[GLOBAL-SET] setVariablesFromService > user_available ::::', user_available);
                this.setAvailableAgentsStatus(user_available);
            }
        } catch (error) {
            this.setAvailableAgentsStatus(null);
            this.logger.error('[GLOBAL-SET] setVariablesFromService > Error is departments: ', error);
        }

        // WIDGET
        try {
            const variables = response.project.widget;
            if (typeof variables !== 'undefined') {
                const hasCalloutTimer = Object.prototype.hasOwnProperty.call(variables, 'calloutTimer');
                const hasCalloutTitle = Object.prototype.hasOwnProperty.call(variables, 'calloutTitle');
                const hasCalloutMsg = Object.prototype.hasOwnProperty.call(variables, 'calloutMsg');
                this.globals.hasCalloutInWidgetConfig = hasCalloutTimer || hasCalloutTitle || hasCalloutMsg;
                for (const key of Object.keys(variables)) {
                    if (key === 'align' && variables[key] === 'left') {
                        const divWidgetContainer = globals.windowContext.document.getElementById('tiledeskdiv');
                        divWidgetContainer.style.left = '0!important';
                        globals['align']= 'left'
                    } else if (key === 'align' && variables[key] === 'right') {
                        const divWidgetContainer = globals.windowContext.document.getElementById('tiledeskdiv');
                        divWidgetContainer.style.right = '0!important';
                        globals['align']= 'right'
                    }
                    // if (variables[key] && variables[key] !== null && key !== 'online_msg')  {
                    //     globals[key] = stringToBoolean(variables[key]); //-> fare test perchè se param è !== string allora ritorna string e non boolean
                    // }
                    if (variables.hasOwnProperty('calloutTimer')) {
                        globals['calloutTimer'] = variables['calloutTimer'];
                    }
                    if (variables.hasOwnProperty('dynamicWaitTimeReply')) {
                        globals['dynamicWaitTimeReply'] =  stringToBoolean(variables['dynamicWaitTimeReply']);
                    }
                    if (variables.hasOwnProperty('logoChat')) {
                        globals['logoChat'] = variables['logoChat'];
                    }
                    if (variables.hasOwnProperty('preChatForm')) {
                        globals['preChatForm'] = variables['preChatForm'];
                    }
                    if (variables.hasOwnProperty('preChatFormCustomFieldsEnabled')) {
                        if(variables.hasOwnProperty('preChatFormJson'))
                            globals['preChatFormJson'] = variables['preChatFormJson'];
                    }
                    if (variables.hasOwnProperty('themeColor')) {
                        globals['themeColor'] = variables['themeColor'];
                        globals['bubbleSentBackground']=variables['themeColor'];
                        globals['bubbleSentTextColor']= invertColor(variables['themeColor'], true);
        
                        // globals['buttonBackgroundColor']= invertColor(variables['themeColor'], true);
                        globals['buttonTextColor'] = variables['themeColor'];
                        // globals['buttonHoverTextColor'] = invertColor(variables['themeColor'], true);
                        globals['buttonHoverBackgroundColor'] = variables['themeColor'];
                    }
                    if (variables.hasOwnProperty('themeColorOpacity')) {
                        // globals[key] = stringToBoolean(variables[key]); -> fare test perchè se param è !== string allora ritorna string e non boolean
                        globals['themeColorOpacity'] = variables['themeColorOpacity'];
                        // globals['bubbleMsgSentTextColor'] = variables['themeForegroundColor'];
                    }
                    if (variables.hasOwnProperty('themeForegroundColor')) {
                        // globals[key] = stringToBoolean(variables[key]); -> fare test perchè se param è !== string allora ritorna string e non boolean
                        globals['themeForegroundColor'] = variables['themeForegroundColor'];
                        // globals['bubbleMsgSentTextColor'] = variables['themeForegroundColor'];
                    }
                    if (variables.hasOwnProperty('nativeRating')) {
                        globals['nativeRating'] = variables['nativeRating'];
                    }
                    if (variables.hasOwnProperty('poweredBy')) {
                        globals['poweredBy'] = variables['poweredBy'];
                    }
                    if (variables.hasOwnProperty('baloonImage')) {
                        globals['baloonImage'] = variables['baloonImage'];
                    }
                    if (variables.hasOwnProperty('allowReopen')) {
                        globals['allowReopen'] = variables['allowReopen'];
                        if(globals.allowReopen && !globals.showInfoMessage.includes('CHAT_CLOSED')){
                            globals.showInfoMessage.push('CHAT_CLOSED')
                        }
                    }
                    if (variables.hasOwnProperty('singleConversation')) {
                        globals['singleConversation'] = variables['singleConversation'];
                    }
                    if (variables.hasOwnProperty('themeColorOpacity')) {
                        globals['themeColorOpacity'] = variables['themeColorOpacity'];
                    }
                    if (variables.hasOwnProperty('fileUploadAccept')) {
                        globals['fileUploadAccept'] = variables['fileUploadAccept'];
                    }
                    if (variables.hasOwnProperty('displayOnDesktop')) {
                        globals['displayOnDesktop'] = variables['displayOnDesktop'];
                    }
                    if (variables.hasOwnProperty('displayOnMobile')) {
                        globals['displayOnMobile'] = variables['displayOnMobile'];
                    }
                    if (variables.hasOwnProperty('onPageChangeVisibilityDesktop')) {
                        globals['onPageChangeVisibilityDesktop'] = variables['onPageChangeVisibilityDesktop'];
                    }
                    if (variables.hasOwnProperty('onPageChangeVisibilityMobile')) {
                        globals['onPageChangeVisibilityMobile'] = variables['onPageChangeVisibilityMobile'];
                    }
                    if (variables.hasOwnProperty('showEmojiFooterButton')) {
                        globals['showEmojiFooterButton'] = variables['showEmojiFooterButton'];
                    }
                    if (variables.hasOwnProperty('showAttachmentFooterButton')) {
                        globals['showAttachmentFooterButton'] = variables['showAttachmentFooterButton'];
                    }
                    if (variables.hasOwnProperty('showAudioRecorderFooterButton')) {
                        globals['showAudioRecorderFooterButton'] = variables['showAudioRecorderFooterButton'];
                    }
                    if (variables.hasOwnProperty('allowedOnSpecificUrl')) {
                        globals['allowedOnSpecificUrl'] = variables['allowedOnSpecificUrl'];
                    }
                    if (variables.hasOwnProperty('allowedOnSpecificUrlList')) {
                        globals['allowedOnSpecificUrlList'] = variables['allowedOnSpecificUrlList'];
                    }
                    if (variables.hasOwnProperty('allowedUploadExtentions')) {
                        globals['fileUploadAccept'] = variables['allowedUploadExtentions'];
                    }
                    if(variables.hasOwnProperty('showAudioStreamFooterButton')) {
                        globals['showAudioStreamFooterButton'] = variables['showAudioStreamFooterButton'];
                    }
                    // v2 home: the switch of the widget configuration (Dashboard); off unless exactly true
                    if (variables.hasOwnProperty('showSuggestedQuestions')) {
                        globals['showSuggestedQuestions'] = variables['showSuggestedQuestions'] === true || stringToBoolean(variables['showSuggestedQuestions']) === true;
                    }
                    // v2 voice mode layout: 'immersive' or the compact default
                    if (variables.hasOwnProperty('voiceLayout')) {
                        globals['voiceLayout'] = toVoiceLayout(variables['voiceLayout']);
                    }
                    // v2 voice: the single conversation starts in voice mode; off unless exactly true
                    if (variables.hasOwnProperty('voiceAutoStart')) {
                        globals['voiceAutoStart'] = variables['voiceAutoStart'] === true || stringToBoolean(variables['voiceAutoStart']) === true;
                    }
                    // v2 voice: end of the session after these seconds without messages; off unless a positive number
                    if (variables.hasOwnProperty('voiceIdleTimeout')) {
                        globals['voiceIdleTimeout'] = toVoiceIdleTimeout(variables['voiceIdleTimeout']);
                    }
                    
                }
            }
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setVariablesFromService widget > Error :', error);
        }

        // IP
        try {
            const strIp = response['ip'];
            const IP = strIp.split(',').shift();
            if ( !this.globals.attributes ) {
                this.globals.attributes = {};
            }
            this.globals.attributes['ipAddress'] = IP;
            this.globals.setAttributeParameter('ipAddress', IP);
            this.logger.debug('[GLOBAL-SET] setVariablesFromService > ipAddress :', IP);
            
            // console.log('this.globals.attributes.IP ----------------->', this.globals.attributes);
        } catch (error) {
            this.logger.error('[GLOBAL-SET] setVariablesFromService > ipAddress > Error :', error);
        }

        this.appStorageService.setItem(LOCALSTORAGE_KEYS.ATTRIBUTES, JSON.stringify(this.globals.attributes))

        // if (response && response.project && response.project.widget !== null) {
        //     this.logger.debug('[GLOBAL-SET] setVariablesFromService response.widget: ', response.project.widget);
        //     const variables = response.project.widget;
        //     if (!variables || variables === undefined) {
        //         return;
        //     }
        //     for (const key of Object.keys(variables)) {
        //         // this.logger.debug('[GLOBAL-SET] setVariablesFromService SET globals from service KEY ---------->', key);
        //         // this.logger.debug('[GLOBAL-SET] setVariablesFromService SET globals from service VAL ---------->', variables[key]);
        //         // sposto l'intero frame a sx se align è = left
        //         if (key === 'align' && variables[key] === 'left') {
        //             const divWidgetContainer = globals.windowContext.document.getElementById('tiledeskiframe');
        //             divWidgetContainer.style.left = '0';
        //         }
        //         if (variables[key] && variables[key] !== null) {
        //             globals[key] = stringToBoolean(variables[key]);
        //         }
        //     }
        //     // this.logger.error('[GLOBAL-SET] setVariablesFromService SET globals == ---------->', globals);
        // }
    }

    /**
    * B: getVariablesFromSettings
    */
    setVariablesFromSettings(globals: Globals) {
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings');
        const windowContext = globals.windowContext;
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings windowContext', globals.windowContext);
        if (!windowContext['tiledesk']) {
            return;
        } else {
            const baseLocation =  windowContext['tiledesk'].getBaseLocation();
            if (baseLocation !== undefined) {
                // globals.setParameter('baseLocation', baseLocation);
                globals.baseLocation = baseLocation;
            }
        }
        let TEMP: any;
        const tiledeskSettings = windowContext['tiledeskSettings'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > tiledeskSettings: ', tiledeskSettings);
        /** css override URL: solo tiledeskSettings, mai da URL / query params */
        TEMP = tiledeskSettings['cssSource'];
        if (TEMP !== undefined) {
            globals.cssSource = TEMP;
        }
        TEMP = tiledeskSettings['tenant'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings >  tenant:: ', TEMP);
        if (TEMP !== undefined) {
            globals.tenant = TEMP;
            // globals.setParameter('tenant', TEMP);
        }
        TEMP = tiledeskSettings['recipientId'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > recipientId:: ', TEMP);
        if (TEMP !== undefined) {
            globals.recipientId = TEMP;
            // globals.setParameter('recipientId', TEMP);
        }
        TEMP = tiledeskSettings['widgetTitle'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > widgetTitle:: ', TEMP);
        if (TEMP !== undefined) {
            globals.widgetTitle = TEMP;
            // globals.setParameter('widgetTitle', TEMP);
        }
        // TEMP = tiledeskSettings['poweredBy'];
        // // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > poweredBy:: ', TEMP);
        // if (TEMP !== undefined) {
        //     globals.poweredBy = TEMP;
        //     // globals.setParameter('poweredBy', TEMP);
        // }
        TEMP = tiledeskSettings['userEmail'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > userEmail:: ', TEMP);
        if (TEMP !== undefined) {
            globals.userEmail = TEMP;
            // globals.setParameter('userEmail', TEMP);
        }
        TEMP = tiledeskSettings['userFullname'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > userFullname:: ', TEMP);
        if (TEMP !== undefined) {
            globals.userFullname = TEMP;
            // globals.setParameter('userFullname', TEMP);
        }
        TEMP = tiledeskSettings['preChatForm'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > preChatForm:: ', TEMP);
        if (TEMP !== undefined) {
            globals.preChatForm = (TEMP === true) ? true : false;
            // globals.setParameter('preChatForm', (TEMP === false) ? false : true);
        }
        /** @deprecated */
        TEMP = tiledeskSettings['isOpen'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > isOpen:: ', TEMP);
        if (TEMP !== undefined) {
            globals.isOpen = (TEMP === true) ? true : false;
            // globals.setParameter('isOpen', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['open'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > open:: ', TEMP);
        if (TEMP !== undefined) {
            globals.isOpen = (TEMP === true) ? true : false;
            // globals.setParameter('open', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['channelType'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > channelType:: ', TEMP);
        if (TEMP !== undefined) {
            globals.channelType = TEMP;
            // globals.setParameter('channelType', TEMP);
        }
        TEMP = tiledeskSettings['lang'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > lang:: ', TEMP);
        if (TEMP !== undefined) {
            globals.lang = TEMP;
            // globals.setParameter('lang', TEMP);
        }
        TEMP = tiledeskSettings['align'];
        if (TEMP !== undefined) {
            globals.align = TEMP;
            // const divWidgetContainer = windowContext.document.getElementById('tiledeskdiv');
            // if (globals.align === 'left') {
            //     divWidgetContainer.classList.add('align-left');
            // } else {
            //     divWidgetContainer.classList.add('align-right');
            // }
        }
        TEMP = tiledeskSettings['marginX'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > marginX:: ', TEMP);
        if (TEMP !== undefined) {
            globals.marginX = TEMP;
            // globals.setParameter('marginX', TEMP);
        }
        TEMP = tiledeskSettings['marginY'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > marginY:: ', TEMP);
        if (TEMP !== undefined) {
            globals.marginY = TEMP;
            // globals.setParameter('marginY', TEMP);
        }
        TEMP = tiledeskSettings['mobileMarginX'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > mobileMarginX:: ', TEMP);
        if (TEMP !== undefined) {
            globals.mobileMarginX = TEMP;
            // globals.setParameter('mobileMarginX', TEMP);
        }
        TEMP = tiledeskSettings['mobileMarginY'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > mobileMarginY:: ', TEMP);
        if (TEMP !== undefined) {
            globals.mobileMarginY = TEMP;
            // globals.setParameter('mobileMarginY', TEMP);
        }
        TEMP = tiledeskSettings['launcherWidth'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > launcherWidth:: ', TEMP);
        if (TEMP !== undefined) {
            globals.launcherWidth = TEMP;
            // globals.setParameter('launcherWidth', TEMP);
        }
        TEMP = tiledeskSettings['launcherHeight'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > launcherHeight:: ', TEMP);
        if (TEMP !== undefined) {
            globals.launcherHeight = TEMP;
            // globals.setParameter('launcherHeight', TEMP);
        }
        TEMP = tiledeskSettings['baloonImage'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > baloonImage:: ', TEMP);
        if (TEMP !== undefined) {
            globals.baloonImage = TEMP;
            // globals.setParameter('baloonImage', TEMP);
        }
        TEMP = tiledeskSettings['baloonShape'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > baloonShape:: ', TEMP);
        if (TEMP !== undefined) {
            globals.baloonShape = TEMP;
            // globals.setParameter('baloonShape', TEMP);
        }
        TEMP = tiledeskSettings['calloutTimer'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > calloutTimer:: ', TEMP);
        if (TEMP !== undefined) {
            globals.calloutTimer = TEMP;
            // globals.setParameter('calloutTimer', TEMP);
        }
        TEMP = tiledeskSettings['calloutTitle'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > calloutTitle:: ', TEMP);
        if (TEMP !== undefined) {
            globals.calloutTitle = TEMP;
            // globals.setParameter('calloutTitle', TEMP);
        }
        TEMP = tiledeskSettings['calloutMsg'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > calloutMsg:: ', TEMP);
        if (TEMP !== undefined) {
            globals.calloutMsg = TEMP;
            // globals.setParameter('calloutMsg', TEMP);
        }
        TEMP = tiledeskSettings['fullscreenMode'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > fullscreenMode:: ', TEMP);
        if (TEMP !== undefined) {
            globals.fullscreenMode = (TEMP === true) ? true : false;
            // globals.setParameter('fullscreenMode', TEMP);
        }
        TEMP = tiledeskSettings['hideHeaderCloseButton'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > hideHeaderCloseButton:: ', TEMP);
        if (TEMP !== undefined) {
            globals.hideHeaderCloseButton = (TEMP === true) ? true : false;
            // globals.setParameter('hideHeaderCloseButton', TEMP);
        }
        TEMP = tiledeskSettings['hideHeaderConversation'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > hideHeaderCloseButton:: ', TEMP);
        if (TEMP !== undefined) {
            globals.hideHeaderConversation = (TEMP === true) ? true : false;
            // globals.setParameter('hideHeaderCloseButton', TEMP);
        }
        TEMP = tiledeskSettings['embed'];
        if (TEMP !== undefined) {
            globals.embed = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['themeColor'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > themeColor:: ', TEMP);
        if (TEMP !== undefined) {
            globals.themeColor = convertColorToRGBA(TEMP, 100);
            globals.bubbleSentBackground = convertColorToRGBA(TEMP, 100);
            globals.bubbleSentTextColor = invertColor(TEMP, true)

            // globals.buttonBackgroundColor = invertColor(TEMP, true);
            globals.buttonTextColor = convertColorToRGBA(TEMP, 100);
            globals.buttonHoverBackgroundColor = convertColorToRGBA(TEMP, 100);
            // globals.buttonHoverTextColor = invertColor(TEMP, true);
        }
        TEMP = tiledeskSettings['themeColorOpacity'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > themeColorOpacity:: ', TEMP);
        if (TEMP !== undefined) {
            globals.themeColorOpacity = +TEMP;
        }
        TEMP = tiledeskSettings['themeForegroundColor'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > themeForegroundColor:: ', TEMP);
        if (TEMP !== undefined) {
            globals.themeForegroundColor = convertColorToRGBA(TEMP, 100);
            // globals.bubbleMsgSentTextColor = convertColorToRGBA(TEMP, 100);
            // globals.setParameter('themeForegroundColor', convertColorToRGBA(TEMP, 100));
        }
        TEMP = tiledeskSettings['allowTranscriptDownload'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > allowTranscriptDownload:: ', TEMP);
        if (TEMP !== undefined) {
            globals.allowTranscriptDownload = (TEMP === true) ? true : false;
            // globals.setParameter('allowTranscriptDownload', TEMP);
        }
        TEMP = tiledeskSettings['startFromHome'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > startFromHome:: ', TEMP);
        if (TEMP !== undefined) {
            globals.startFromHome = (TEMP === true) ? true : false;
            // globals.setParameter('startFromHome', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['logoChat'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > logoChat:: ', TEMP);
        if (TEMP !== undefined) {
            globals.logoChat = TEMP;
            // globals.setParameter('logoChat', TEMP);
        }
        TEMP = tiledeskSettings['welcomeTitle'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > welcomeTitle:: ', TEMP);
        if (TEMP !== undefined) {
            globals.welcomeTitle = TEMP;
            // globals.setParameter('welcomeTitle', TEMP);
        }
        TEMP = tiledeskSettings['welcomeMsg'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > welcomeMsg:: ', TEMP);
        if (TEMP !== undefined) {
            globals.welcomeMsg = TEMP;
            // globals.setParameter('welcomeMsg', TEMP);
        }
        TEMP = tiledeskSettings['autoStart'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > autoStart:: ', TEMP);
        if (TEMP !== undefined) {
            globals.autoStart = (TEMP === true) ? true : false;
            // globals.setParameter('autoStart', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['startHidden'];
        if (TEMP !== undefined) {
            globals.startHidden = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['isShown'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > isShown:: ', TEMP);
        if (TEMP !== undefined) {
            globals.isShown = (TEMP === true) ? true : false;
            // globals.setParameter('isShown', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['filterByRequester'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > filterByRequester:: ', TEMP);
        if (TEMP !== undefined) {
            globals.filterByRequester = (TEMP === true) ? true : false;
            // globals.setParameter('filterByRequester', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['showWaitTime'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showWaitTime:: ', TEMP);
        if (TEMP !== undefined) {
            globals.showWaitTime = (TEMP === true) ? true : false;
            // globals.setParameter('showWaitTime', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['showAvailableAgents'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showAvailableAgents:: ', TEMP);
        if (TEMP !== undefined) {
            globals.showAvailableAgents = (TEMP === true) ? true : false;
            // globals.setParameter('showAvailableAgents', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['showLogoutOption'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showLogoutOption:: ', TEMP);
        if (TEMP !== undefined) {
            globals.showLogoutOption = (TEMP === true) ? true : false;
            // globals.setParameter('showLogoutOption', (TEMP === false) ? false : true);
        }
        TEMP = tiledeskSettings['customAttributes'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > customAttributes:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.customAttributes = TEMP;
        }
        TEMP = tiledeskSettings['showAllConversations'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showAllConversations:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.showAllConversations = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['showSuggestedQuestions'];
        if (TEMP !== undefined) {
            globals.showSuggestedQuestions = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['voiceLayout'];
        if (TEMP !== undefined) {
            globals.voiceLayout = toVoiceLayout(TEMP);
        }
        TEMP = tiledeskSettings['voiceAutoStart'];
        if (TEMP !== undefined) {
            globals.voiceAutoStart = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['voiceIdleTimeout'];
        if (TEMP !== undefined) {
            globals.voiceIdleTimeout = toVoiceIdleTimeout(TEMP);
        }
        TEMP = tiledeskSettings['suggestedQuestions'];
        if (TEMP !== undefined) {
            globals.suggestedQuestions = cleanSuggestedQuestions(TEMP);
        }
        // TEMP = tiledeskSettings['privacyField'];
        // // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > privacyField:: ', TEMP]);
        // if (TEMP !== undefined) {
        //     globals.privacyField = TEMP;
        // }
        TEMP = tiledeskSettings['dynamicWaitTimeReply'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > dynamicWaitTimeReply:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.dynamicWaitTimeReply =  stringToBoolean(TEMP);
        }
        TEMP = tiledeskSettings['soundEnabled'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > soundEnabled:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.soundEnabled = TEMP;
        }
        TEMP = tiledeskSettings['keyboardSoundVolume'];
        if (TEMP !== undefined) {
            globals.keyboardSoundVolume = +TEMP;
        }
        TEMP = tiledeskSettings['keyboardSoundFile'];
        if (TEMP !== undefined) {
            globals.keyboardSoundFile = TEMP;
        }
        TEMP = tiledeskSettings['openExternalLinkButton'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > openExternalLinkButton:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.openExternalLinkButton = TEMP;
        }
        TEMP = tiledeskSettings['hideCloseConversationOptionMenu'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > hideHeaderConversationOptionsMenu:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.hideCloseConversationOptionMenu = (TEMP === true) ? true : false;;
        }
        TEMP = tiledeskSettings['hideHeaderConversationOptionsMenu'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > hideHeaderConversationOptionsMenu:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.hideHeaderConversationOptionsMenu = (TEMP === true) ? true : false;;
        }
        TEMP = tiledeskSettings['hideSettings'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > hideSettings:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.hideSettings = (TEMP === true) ? true : false;;
        }
        TEMP = tiledeskSettings['isLogEnabled'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > isLogEnabled:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.isLogEnabled = TEMP;
        }
        TEMP = tiledeskSettings['preChatFormJson'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > preChatFormJson:: ', TEMP]);
        if (TEMP !== undefined) {
            if(isJsonArray(TEMP)){
                globals.preChatFormJson = TEMP;
            }
        }
        TEMP = tiledeskSettings['bubbleSentBackground'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > bubbleSentBackground:: ', TEMP);
        if (TEMP !== undefined) {
            globals.bubbleSentBackground = convertColorToRGBA(TEMP, 100);
            globals.bubbleSentTextColor = invertColor(TEMP, true);

            // globals.buttonBackgroundColor= invertColor(TEMP, true);
            globals.buttonTextColor = convertColorToRGBA(TEMP, 100);
            globals.buttonHoverBackgroundColor = convertColorToRGBA(TEMP, 100);
            // globals.buttonHoverTextColor = invertColor(TEMP, true);
        }
        TEMP = tiledeskSettings['bubbleSentTextColor'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > bubbleSentTextColor:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.bubbleSentTextColor = convertColorToRGBA(TEMP, 100);
        }
        TEMP = tiledeskSettings['bubbleReceivedBackground'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > bubbleReceivedBackground:: ', TEMP);
        if (TEMP !== undefined) {
            globals.bubbleReceivedBackground = convertColorToRGBA(TEMP, 100);
            globals.bubbleReceivedTextColor = invertColor(TEMP, true)
        }
        TEMP = tiledeskSettings['bubbleReceivedTextColor'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > bubbleReceivedTextColor:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.bubbleReceivedTextColor = convertColorToRGBA(TEMP, 100);
        }
        TEMP = tiledeskSettings['fontSize'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > fontSize:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.fontSize = TEMP;
        }
        TEMP = tiledeskSettings['fontFamily'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > fontFamily:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.fontFamily = TEMP + ',' + globals.fontFamily;
        }
        TEMP = tiledeskSettings['fontFamilySource'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > fontFamilySource:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.fontFamilySource = TEMP;
        }
        TEMP = tiledeskSettings['buttonFontSize'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > buttonFontSize:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.buttonFontSize = TEMP;
        }
        TEMP = tiledeskSettings['buttonBackgroundColor'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > buttonBackgroundColor:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.buttonBackgroundColor = convertColorToRGBA(TEMP, 100);
            globals.buttonTextColor = invertColor(TEMP, true);
            globals.buttonHoverBackgroundColor = invertColor(TEMP, true);
            globals.buttonHoverTextColor = convertColorToRGBA(TEMP, 100);
        }
        TEMP = tiledeskSettings['buttonTextColor'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > buttonTextColor:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.buttonTextColor = convertColorToRGBA(TEMP, 100);
            globals.buttonHoverBackgroundColor = convertColorToRGBA(TEMP, 100);
        }
        TEMP = tiledeskSettings['buttonHoverBackgroundColor'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > buttonHoverBackgroundColor:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.buttonHoverBackgroundColor = convertColorToRGBA(TEMP, 100);
        }
        TEMP = tiledeskSettings['buttonHoverTextColor'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > buttonHoverTextColor:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.buttonHoverTextColor = convertColorToRGBA(TEMP, 100);
        }
        TEMP = tiledeskSettings['singleConversation'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > singleConversation:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.singleConversation = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['restartConversation'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > restartConversation:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.restartConversation = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['nativeRating'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > nativeRating:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.nativeRating = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['showInfoMessage'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showInfoMessage:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.showInfoMessage = TEMP.split(',').map(key => { return key.trim()});
        }
        TEMP = tiledeskSettings['typingLocation'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > typingLocation:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.typingLocation = TEMP;
        }
        TEMP = tiledeskSettings['allowReopen'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > allowReopen:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.allowReopen = (TEMP === true) ? true : false;
            if(globals.allowReopen && !globals.showInfoMessage.includes('CHAT_CLOSED')){
                globals.showInfoMessage.push('CHAT_CLOSED')
            }
        }
        // TEMP = tiledeskSettings['continueConversationBeforeTime'];
        // // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > continueConversationBeforeTime:: ', TEMP]);
        // if (TEMP !== undefined) {
        //     globals.continueConversationBeforeTime = +TEMP;
        // }
        TEMP = tiledeskSettings['participants'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > participants:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.participants = TEMP.split(',').map(key => { return key.trim()});
        }
        TEMP = tiledeskSettings['whatsappNumber'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > whatsappNumber:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.whatsappNumber = TEMP;
        }
        TEMP = tiledeskSettings['messangerPageTitle'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > messangerPageTitle:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.messangerPageTitle = TEMP;
        } 
        TEMP = tiledeskSettings['telegramUsername'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > telegramUsername:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.telegramUsername = TEMP;
        }
        TEMP = tiledeskSettings['fileUploadAccept'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > fileUploadAccept:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.fileUploadAccept = TEMP;
        } 
        TEMP = tiledeskSettings['disconnetTime'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > disconnetTime:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.disconnetTime = +TEMP;
        }
        TEMP = tiledeskSettings['displayOnDesktop'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > displayOnDesktop:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.displayOnDesktop = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['displayOnMobile'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > displayOnMobile:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.displayOnMobile = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['onPageChangeVisibilityDesktop'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > onPageChangeVisibilityDesktop:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.onPageChangeVisibilityDesktop = TEMP;
        }
        TEMP = tiledeskSettings['onPageChangeVisibilityMobile'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > onPageChangeVisibilityMobile:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.onPageChangeVisibilityMobile = TEMP;
        }    
        TEMP = tiledeskSettings['showAttachmentFooterButton'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showAttachmentFooterButton:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.showAttachmentFooterButton = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['showEmojiFooterButton'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showEmojiFooterButton:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.showEmojiFooterButton = (TEMP === true) ? true : false;
        } 
        TEMP = tiledeskSettings['showAudioRecorderFooterButton'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showAudioRecorderFooterButton:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.showAudioRecorderFooterButton = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['showAudioStreamFooterButton'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > showAudioStreamFooterButton:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.showAudioStreamFooterButton = (TEMP === true) ? true : false;
        }
        TEMP = tiledeskSettings['size'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > size:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.size = TEMP;
        } 

        TEMP = tiledeskSettings['closeChatInConversation'];
        // this.logger.debug('[GLOBAL-SET] setVariablesFromSettings > closeChatInConversation:: ', TEMP]);
        if (TEMP !== undefined) {
            globals.closeChatInConversation = (TEMP === true) ? true : false;
        }
    }

    /**
     * C: getVariablesFromAttributeHtml
     * desueto, potrebbe essere commentato.
     */
    setVariablesFromAttributeHtml(globals: Globals, el: ElementRef) {
        // this.logger.debug('[GLOBAL-SET] getVariablesFromAttributeHtml', el);
        // const projectid = el.nativeElement.getAttribute('projectid');
        // if (projectid !== null) {
        //     globals.setParameter('projectid', projectid);
        // }
        // https://stackoverflow.com/questions/45732346/externally-pass-values-to-an-angular-application
        let TEMP: any;
        TEMP = el.nativeElement.getAttribute('tenant');
        if (TEMP !== null) {
            this.globals.tenant = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('recipientId');
        if (TEMP !== null) {
            this.globals.recipientId = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('widgetTitle');
        if (TEMP !== null) {
            this.globals.widgetTitle = TEMP;
        }
        // TEMP = el.nativeElement.getAttribute('poweredBy');
        // if (TEMP !== null) {
        //     this.globals.poweredBy = TEMP;
        // }
        // TEMP = el.nativeElement.getAttribute('userId');
        // if (TEMP !== null) {
        //     this.globals.userId = TEMP;
        // }
        TEMP = el.nativeElement.getAttribute('userEmail');
        if (TEMP !== null) {
            this.globals.userEmail = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('userFullname');
        if (TEMP !== null) {
            this.globals.userFullname = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('preChatForm');
        if (TEMP !== null) {
            this.globals.preChatForm = (TEMP === true) ? true : false;
        }
        /** @deprecated */
        TEMP = el.nativeElement.getAttribute('isOpen');
        if (TEMP !== null) {
            this.globals.isOpen = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('open');
        if (TEMP !== null) {
            this.globals.isOpen = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('channelType');
        if (TEMP !== null) {
            this.globals.channelType = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('lang');
        if (TEMP !== null) {
            this.globals.lang = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('align');
        if (TEMP !== null) {
            this.globals.align = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('marginX');
        if (TEMP !== null) {
            this.globals.marginX = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('marginY');
        if (TEMP !== null) {
            this.globals.marginY = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('mobileMarginX');
        if (TEMP !== null) {
            this.globals.mobileMarginX = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('mobileMarginY');
        if (TEMP !== null) {
            this.globals.mobileMarginY = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('launcherWidth');
        if (TEMP !== null) {
            this.globals.launcherWidth = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('launcherHeight');
        if (TEMP !== null) {
            this.globals.launcherHeight= TEMP;
        }
        TEMP = el.nativeElement.getAttribute('baloonImage');
        if (TEMP !== null) {
            this.globals.baloonImage= TEMP;
        }
        TEMP = el.nativeElement.getAttribute('baloonShape');
        if (TEMP !== null) {
            this.globals.baloonShape= TEMP;
        }
        TEMP = el.nativeElement.getAttribute('calloutTimer');
        if (TEMP !== null) {
            this.globals.calloutTimer = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('welcomeMsg');
        if (TEMP !== null) {
            this.globals.welcomeMsg = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('welcomeTitle');
        if (TEMP !== null) {
            this.globals.welcomeTitle = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('calloutTitle');
        if (TEMP !== null) {
            this.globals.calloutTitle = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('calloutMsg');
        if (TEMP !== null) {
            this.globals.calloutMsg = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('startFromHome');
        if (TEMP !== null) {
            this.globals.startFromHome = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('logoChat');
        if (TEMP !== null) {
            this.globals.logoChat = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('autoStart');
        if (TEMP !== null) {
            this.globals.autoStart = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('startHidden');
        if (TEMP !== null) {
            this.globals.startHidden = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('isShown');
        if (TEMP !== null) {
            this.globals.isShown = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('isLogEnabled');
        if (TEMP !== null) {
            this.globals.isLogEnabled = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('filterByRequester');
        if (TEMP !== null) {
            this.globals.filterByRequester = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('departmentID');
        if (TEMP !== null) {
            this.globals.departmentID = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('showAllConversations');
        if (TEMP !== null) {
            this.globals.showAllConversations = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('showSuggestedQuestions');
        if (TEMP !== null) {
            this.globals.showSuggestedQuestions = (stringToBoolean(TEMP) === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('voiceLayout');
        if (TEMP !== null) {
            this.globals.voiceLayout = toVoiceLayout(TEMP);
        }
        TEMP = el.nativeElement.getAttribute('voiceAutoStart');
        if (TEMP !== null) {
            this.globals.voiceAutoStart = (stringToBoolean(TEMP) === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('voiceIdleTimeout');
        if (TEMP !== null) {
            this.globals.voiceIdleTimeout = toVoiceIdleTimeout(TEMP);
        }
        // TEMP = el.nativeElement.getAttribute('privacyField');
        // if (TEMP !== null) {
        //     this.globals.privacyField = TEMP;
        // }
        TEMP = el.nativeElement.getAttribute('dynamicWaitTimeReply');
        if (TEMP !== null) {
            this.globals.dynamicWaitTimeReply =  stringToBoolean(TEMP);
        }
        TEMP = el.nativeElement.getAttribute('soundEnabled');
        if (TEMP !== null) {
            this.globals.soundEnabled = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('keyboardSoundVolume');
        if (TEMP !== null) {
            this.globals.keyboardSoundVolume = +TEMP;
        }
        TEMP = el.nativeElement.getAttribute('keyboardSoundFile');
        if (TEMP !== null) {
            this.globals.keyboardSoundFile = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('openExternalLinkButton');
        if (TEMP !== null) {
            this.globals.openExternalLinkButton = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('hideHeaderConversationOptionsMenu');
        if (TEMP !== null) {
            this.globals.hideHeaderConversationOptionsMenu = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('hideCloseConversationOptionMenu');
        if (TEMP !== null) {
            this.globals.hideCloseConversationOptionMenu = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('hideSettings');
        if (TEMP !== null) {
            this.globals.hideSettings = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('logLevel');
        if (TEMP !== null) {
            this.globals.logLevel = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('preChatFormJson');
        if (TEMP !== null) {
            this.globals.preChatFormJson = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('fontSize');
        if (TEMP !== null) {
            this.globals.fontSize = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('fontFamily');
        if (TEMP !== null) {
            this.globals.fontFamily = TEMP + ',' + this.globals.fontFamily;
        }
        TEMP = el.nativeElement.getAttribute('fontFamilySource');
        if (TEMP !== null) {
            this.globals.fontFamilySource = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('buttonFontSize');
        if (TEMP !== null) {
            this.globals.buttonFontSize = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('buttonBackgroundColor');
        if (TEMP !== null) {
            this.globals.buttonBackgroundColor = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('buttonTextColor');
        if (TEMP !== null) {
            this.globals.buttonTextColor = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('buttonHoverBackgroundColor');
        if (TEMP !== null) {
            this.globals.buttonHoverBackgroundColor = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('buttonHoverTextColor');
        if (TEMP !== null) {
            this.globals.buttonHoverTextColor = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('embed');
        if (TEMP !== null) {
            this.globals.embed = (stringToBoolean(TEMP) === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('singleConversation');
        if (TEMP !== null) {
            this.globals.singleConversation = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('restartConversation');
        if (TEMP !== null) {
            this.globals.restartConversation = (TEMP === true) ? true : false;;
        }
        TEMP = el.nativeElement.getAttribute('nativeRating');
        if (TEMP !== null) {
            this.globals.nativeRating = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('showInfoMessage');
        if (TEMP !== null) {
            this.globals.showInfoMessage = TEMP.split(',').map(key => { return key.trim()})
        }
        TEMP = el.nativeElement.getAttribute('typingLocation');
        if (TEMP !== null) {
            this.globals.typingLocation = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('allowReopen');
        if (TEMP !== null) {
            this.globals.allowReopen = TEMP;
            if(this.globals.allowReopen && !this.globals.showInfoMessage.includes('CHAT_CLOSED')){
                this.globals.showInfoMessage.push('CHAT_CLOSED')
            }
        }
        // TEMP = el.nativeElement.getAttribute('continueConversationBeforeTime');
        // if (TEMP !== null) {
        //     this.globals.continueConversationBeforeTime = +TEMP;
        // }
        TEMP = el.nativeElement.getAttribute('participants');
        if (TEMP !== null) {
            this.globals.participants = TEMP.split(',').map(key => { return key.trim()});
        }
        TEMP = el.nativeElement.getAttribute('fileUploadAccept');
        if (TEMP !== null) {
            this.globals.fileUploadAccept = TEMP;
        }
        TEMP = el.nativeElement.getAttribute('disconnetTime');
        if (TEMP !== null) {
            this.globals.disconnetTime = +TEMP;
        }
        TEMP = el.nativeElement.getAttribute('showAttachmentFooterButton');
        if (TEMP !== null) {
            this.globals.showAttachmentFooterButton = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('showEmojiFooterButton');
        if (TEMP !== null) {
            this.globals.showEmojiFooterButton = (TEMP === true) ? true : false;
        }
        TEMP = el.nativeElement.getAttribute('showAudioRecorderFooterButton');
        if (TEMP !== null) {
            this.globals.showAudioRecorderFooterButton = (TEMP === true) ? true : false;
        }
        
        
    }


    /**
    * D: setVariableFromUrlParameters
    */
    setVariablesFromUrlParameters(globals: Globals) {
        this.logger.debug('[GLOBAL-SET] setVariablesFromUrlParameters: ');
        const windowContext = globals.windowContext;
        let TEMP: any;
        TEMP = getParameterByName(windowContext, 'tiledesk_tenant');
        if (TEMP) {
            globals.tenant = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_recipientId');
        if (TEMP) {
            globals.recipientId = stringToBoolean(TEMP);
        }

        // TEMP = getParameterByName(windowContext, 'tiledesk_projectid');
        // if (TEMP) {
        //     globals.projectid = stringToBoolean(TEMP);
        // }

        TEMP = getParameterByName(windowContext, 'tiledesk_widgetTitle');
        if (TEMP) {
            globals.widgetTitle = stringToBoolean(TEMP);
        }

        // TEMP = getParameterByName(windowContext, 'tiledesk_poweredBy');
        // if (TEMP) {
        //     globals.poweredBy = stringToBoolean(TEMP);
        // }

        // TEMP = getParameterByName(windowContext, 'tiledesk_userid');
        // if (TEMP) {
        //     globals.userId = stringToBoolean(TEMP);
        // }

        TEMP = getParameterByName(windowContext, 'tiledesk_userEmail');
        if (TEMP) {
            globals.userEmail = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_userFullname');
        if (TEMP) {
            globals.userFullname = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_channelType');
        if (TEMP) {
            globals.channelType = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_lang');
        if (TEMP) {
            globals.lang = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_calloutTimer');
        if (TEMP) {
            globals.calloutTimer = Number(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_align');
        if (TEMP) {
            globals.align = stringToBoolean(TEMP);
            // const divWidgetContainer = windowContext.document.getElementById('tiledeskdiv');
            // if (globals.align === 'left') {
            //     divWidgetContainer.classList.add('align-left');
            // } else {
            //     divWidgetContainer.classList.add('align-right');
            // }
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_marginX');
        if (TEMP) {
            globals.marginX = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_marginY');
        if (TEMP) {
            globals.marginY = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_mobileMarginX');
        if (TEMP) {
            globals.mobileMarginX = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_mobileMarginY');
        if (TEMP) {
            globals.mobileMarginY = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_launcherWidth');
        if (TEMP) {
            globals.launcherWidth = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_launcherHeight');
        if (TEMP) {
            globals.launcherHeight = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_baloonImage');
        if (TEMP) {
            globals.baloonImage = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_baloonShape');
        if (TEMP) {
            globals.baloonShape = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_welcomeMsg');
        if (TEMP) {
            globals.welcomeMsg = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_calloutTitle');
        if (TEMP) {
            globals.calloutTitle = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_calloutMsg');
        if (TEMP) {
            globals.calloutMsg = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_hideHeaderCloseButton');
        if (TEMP) {
            globals.hideHeaderCloseButton = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_hideHeaderConversation');
        if (TEMP) {
            globals.hideHeaderConversation = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_embed');
        if (TEMP) {
            globals.embed = (stringToBoolean(TEMP) === true) ? true : false;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_themeColor');
        if (TEMP) {
            const themecolor = stringToBoolean(TEMP);
            globals.themeColor = convertColorToRGBA(themecolor, 100);
            globals.bubbleSentBackground = convertColorToRGBA(themecolor, 100);

            // globals.buttonBackgroundColor = invertColor(themecolor, true);
            globals.buttonTextColor = convertColorToRGBA(themecolor, 100);
            globals.buttonHoverBackgroundColor = convertColorToRGBA(themecolor, 100);
            // globals.buttonHoverTextColor = invertColor(themecolor, true);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_themeColorOpacity');
        if (TEMP) {
            globals.themeColorOpacity = +TEMP
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_themeForegroundColor');
        if (TEMP) {
            const themeforegroundcolor = stringToBoolean(TEMP);
            globals.themeForegroundColor = convertColorToRGBA(themeforegroundcolor, 100);
            globals.bubbleSentTextColor = convertColorToRGBA(themeforegroundcolor, 100);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_logoChat');
        if (TEMP) {
            globals.logoChat = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_welcomeTitle');
        if (TEMP) {
            globals.welcomeTitle = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_autoStart');
        if (TEMP) {
            globals.autoStart = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_startHidden');
        if (TEMP) {
            globals.startHidden = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_isShown');
        if (TEMP) {
            globals.isShown = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_isLogEnabled');
        if (TEMP) {
            globals.isLogEnabled = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_filterByRequester');
        if (TEMP) {
            globals.filterByRequester = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_showWaitTime');
        if (TEMP) {
            globals.showWaitTime = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_showAvailableAgents');
        if (TEMP) {
            globals.showAvailableAgents = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_showLogoutOption');
        if (TEMP) {
            globals.showLogoutOption = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_preChatForm');
        if (TEMP) {
            globals.preChatForm = stringToBoolean(TEMP);
        }

        /** @deprecated */
        TEMP = getParameterByName(windowContext, 'tiledesk_isOpen');
        if (TEMP) {
            globals.isOpen = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_open');
        if (TEMP) {
            globals.isOpen = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_allowTranscriptDownload');
        if (TEMP) {
            globals.allowTranscriptDownload = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_startFromHome');
        if (TEMP) {
            globals.startFromHome = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_fullscreenMode');
        if (TEMP) {
            globals.fullscreenMode = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_customAttributes');
        if (TEMP) {
            globals.customAttributes = JSON.parse(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_departmentID');
        if (TEMP) {
            globals.departmentID = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_persistence');
        if (TEMP) {
            globals.persistence = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_showAllConversations');
        if (TEMP) {
            globals.showAllConversations = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_showSuggestedQuestions');
        if (TEMP) {
            globals.showSuggestedQuestions = (stringToBoolean(TEMP) === true) ? true : false;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_voiceLayout');
        if (TEMP) {
            globals.voiceLayout = toVoiceLayout(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_voiceAutoStart');
        if (TEMP) {
            globals.voiceAutoStart = (stringToBoolean(TEMP) === true) ? true : false;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_voiceIdleTimeout');
        if (TEMP) {
            globals.voiceIdleTimeout = toVoiceIdleTimeout(TEMP);
        }

        // TEMP = getParameterByName(windowContext, 'tiledesk_privacyField');
        // if (TEMP) {
        //     globals.privacyField = TEMP;
        // }

        TEMP = getParameterByName(windowContext, 'tiledesk_jwt');
        if (TEMP) {
            globals.jwt = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_dynamicWaitTimeReply');
        if (TEMP) {
            globals.dynamicWaitTimeReply = stringToBoolean(TEMP); 
        }
        
        TEMP = getParameterByName(windowContext, 'tiledesk_soundEnabled');
        if (TEMP) {
            globals.soundEnabled = stringToBoolean(TEMP); 
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_keyboardSoundVolume');
        if (TEMP) {
            globals.keyboardSoundVolume = +TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_keyboardSoundFile');
        if (TEMP) {
            globals.keyboardSoundFile = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_openExternalLinkButton');
        if (TEMP) {
            globals.openExternalLinkButton = stringToBoolean(TEMP); 
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_hideHeaderConversationOptionsMenu');
        if (TEMP) {
            globals.hideHeaderConversationOptionsMenu = stringToBoolean(TEMP); 
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_hideCloseConversationOptionMenu');
        if (TEMP) {
            globals.hideCloseConversationOptionMenu = stringToBoolean(TEMP); 
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_hideSettings');
        if (TEMP) {
            globals.hideSettings = stringToBoolean(TEMP); 
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_logLevel');
        if (TEMP) {
            globals.logLevel = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_preChatFormJson');
        if (TEMP) {
            globals.preChatFormJson = JSON.parse(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_bubbleSentBackground');
        if (TEMP) {
            const bubbleSentBackground = stringToBoolean(TEMP);
            globals.bubbleSentBackground = convertColorToRGBA(bubbleSentBackground, 100);
            globals.bubbleSentTextColor = invertColor(bubbleSentBackground, true)

            // globals.buttonBackgroundColor= invertColor(bubbleSentBackground, true);
            globals.buttonTextColor = convertColorToRGBA(bubbleSentBackground, 100);
            globals.buttonHoverBackgroundColor = convertColorToRGBA(bubbleSentBackground, 100);
            // globals.buttonHoverTextColor = invertColor(bubbleSentBackground, true);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_bubbleSentTextColor');
        if (TEMP) {
            const bubbleSentTextColor = stringToBoolean(TEMP);
            globals.bubbleSentTextColor = convertColorToRGBA(bubbleSentTextColor, 100);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_bubbleReceivedBackground');
        if (TEMP) {
            const bubbleReceivedBackground = stringToBoolean(TEMP);
            globals.bubbleReceivedBackground = convertColorToRGBA(bubbleReceivedBackground, 100);
            globals.bubbleReceivedTextColor = invertColor(TEMP, true)
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_bubbleReceivedTextColor');
        if (TEMP) {
            const bubbleReceivedTextColor = stringToBoolean(TEMP);
            globals.bubbleReceivedTextColor = convertColorToRGBA(bubbleReceivedTextColor, 100);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_fontSize');
        if (TEMP) {
            globals.fontSize = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_fontFamily');
        if (TEMP) {
            globals.fontFamily = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_buttonFontSize');
        if (TEMP) {
            globals.buttonFontSize = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_buttonBackgroundColor');
        if (TEMP) {
            const buttonBackgroundColor = stringToBoolean(TEMP);
            globals.buttonBackgroundColor = convertColorToRGBA(buttonBackgroundColor, 100);
            globals.buttonTextColor = invertColor(buttonBackgroundColor, true);
            globals.buttonHoverBackgroundColor = invertColor(buttonBackgroundColor, true);
            globals.buttonHoverTextColor = convertColorToRGBA(buttonBackgroundColor, 100);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_buttonTextColor');
        if (TEMP) {
            const buttonTextColor = stringToBoolean(TEMP);
            globals.buttonTextColor = convertColorToRGBA(buttonTextColor, 100);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_buttonHoverBackgroundColor');
        if (TEMP) {
            const buttonHoverBackgroundColor = stringToBoolean(TEMP);
            globals.buttonHoverBackgroundColor = convertColorToRGBA(buttonHoverBackgroundColor, 100);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_buttonHoverTextColor');
        if (TEMP) {
            const buttonHoverTextColor = stringToBoolean(TEMP);
            globals.buttonHoverTextColor = convertColorToRGBA(buttonHoverTextColor, 100);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_singleConversation');
        if (TEMP) {
            globals.singleConversation = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_restartConversation');
        if (TEMP) {
            globals.restartConversation = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_nativeRating');
        if (TEMP) {
            globals.nativeRating = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_typingLocation');
        if (TEMP) {
            globals.typingLocation = TEMP;
        }
        
        TEMP = getParameterByName(windowContext, 'tiledesk_showInfoMessage');
        if (TEMP) {
            globals.showInfoMessage = TEMP.split(',').map(key => { return key.trim()});
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_allowReopen');
        if (TEMP) {
            globals.allowReopen = stringToBoolean(TEMP);
            if(globals.allowReopen && !globals.showInfoMessage.includes('CHAT_CLOSED')){
                globals.showInfoMessage.push('CHAT_CLOSED')
            }
        }

        // TEMP = getParameterByName(windowContext, 'tiledesk_continueConversationBeforeTime');
        // if (TEMP) {
        //     globals.continueConversationBeforeTime = +TEMP;
        // }

        TEMP = getParameterByName(windowContext, 'tiledesk_participants');
        if (TEMP) {
            globals.participants = TEMP.split(',').map(key => { return key.trim()});
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_fileUploadAccept');
        if (TEMP) {
            globals.fileUploadAccept = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_disconnetTime');
        if (TEMP) {
            globals.disconnetTime = stringToNumber(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_hiddenMessage');
        if (TEMP) {
            globals.hiddenMessage = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'td_draft');
        if (TEMP) {
            globals.isDevMode = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_showAttachmentFooterButton');
        if (TEMP) {
            globals.showAttachmentFooterButton = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_showAudioStreamFooterButton');
        if (TEMP) {
            globals.showAudioStreamFooterButton = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_showEmojiFooterButton');
        if (TEMP) {
            globals.showEmojiFooterButton = stringToBoolean(TEMP);
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_size');
        if (TEMP) {
            globals.size = TEMP;
        }

        TEMP = getParameterByName(windowContext, 'tiledesk_closeChatInConversation');
        if (TEMP) {
            globals.closeChatInConversation = stringToBoolean(TEMP);
        }
        
    }

    /**
     * E: setVariableFromStorage
     * recupero il dictionary global dal local storage
     * aggiorno tutti i valori di globals
     * @param globals
     */
    setVariableFromStorage(globals: Globals) {
        this.logger.debug('[GLOBAL-SET] setVariableFromStorage :::::::: SET VARIABLE ---------->', Object.keys(globals));
        for (const key of Object.keys(globals)) {
            if (globals.isMobile === true && key === 'size') {
                // On mobile we always open fullscreen, so legacy/persisted widget size must be ignored.
                try {
                    this.appStorageService.removeItem(LOCALSTORAGE_KEYS.SIZE);
                } catch (e) {
                    this.logger.warn('[GLOBAL-SET] setVariableFromStorage > cannot remove size from storage', e);
                }
                continue;
            }
            if (key === LOCALSTORAGE_KEYS.RECIPIENT_ID) {
                // the stored recipientId must be validated against its owner: it is read only through getStoredRecipientId()
                continue;
            }
            const val = this.appStorageService.getItem(key);
            // this.logger.debug('[GLOBAL-SET] setVariableFromStorage SET globals KEY ---------->', key);
            // this.logger.debug('[GLOBAL-SET] setVariableFromStorage SET globals VAL ---------->', val);
            if (val && val !== null) {
                // globals.setParameter(key, val);
                globals[key] = stringToBoolean(val);
            }
            // this.logger.debug('[GLOBAL-SET] setVariableFromStorage SET globals == ---------->', globals);
        }
    }

     // ========= begin:: GET DEPARTEMENTS ============//
    /**
     * INIT DEPARTMENT:
     * get departments list
     * set department default
     * CALL AUTHENTICATION
    */
    initDepartments(departments: any) {
        this.globals.setParameter('departmentSelected', null);
        this.globals.setParameter('departmentDefault', null);
        this.logger.info('[GLOBAL-SET] initDepartments departments ::::', departments);
        if (departments === null ) { return; }
        this.globals.departments = departments;
        if (departments.length === 1) {
            // UN SOLO DEPARTMENT
            this.logger.debug('[GLOBAL-SET] initDepartments DEPARTMENT FIRST ::::', departments[0]);
            this.globals.setParameter('departmentDefault', departments[0]);
            this.setDepartment(departments[0]);
            // return false;
        } else if (departments.length > 1) {
            // there are more then 1 department
            this.logger.debug('[GLOBAL-SET] initDepartments > MORE THAN 1 DEPARTMENT ::::', departments[0]);
            let i = 0;
            departments.forEach(department => {
                if (department['default'] === true) {
                    // this.globals.departmentDefault = department;
                    // console.log('this.globals.offline_msg ::::', department['offline_msg']);
                    // console.log('this.globals.online_msg ::::', department['online_msg']);
                    // departments.splice(i, 1);
                    this.globals.setParameter('departmentDefault', departments[i]);
                    this.setDepartment(departments[i]);
                    return;
                }
                i++;
            });
            // this.globals.setParameter('departmentDefault', departments[0]);
            // this.setDepartment(departments[0]);
        } else {
            // DEPARTMENT DEFAULT NON RESTITUISCE RISULTATI !!!!
            this.logger.error('[GLOBAL-SET] initDepartments > DEPARTMENT DEFAULT NON RESTITUISCE RISULTATI ::::');
            // return;
        }

        // this.setDepartmentFromExternal(); // chiamata ridondante viene fatta nel setParameters come ultima operazione
    }


    setDepartmentFromExternal() {
        // se esiste un departmentID impostato dall'esterno,
        // creo un department di default e lo imposto come department di default
        // this.logger.debug('[GLOBAL-SET] setDepartmentFromExternal > EXTERNAL departmentID ::::' + this.globals.departmentID);
        let isValidID = false;
        if (this.globals.departmentID) {
            this.globals.departments.forEach(department => {
                if (department._id === this.globals.departmentID) {
                    console.log('[GLOBAL-SET] setDepartmentFromExternal > EXTERNAL DEPARTMENT ::::' + department._id);
                    this.globals.setParameter('departmentDefault', department);
                    this.setDepartment(department);
                    isValidID = true;
                    return;
                }
            });
            if (isValidID === false) {
                // se l'id passato non corrisponde a nessun id dipartimento esistente viene annullato
                // per permettere di passare dalla modale dell scelta del dipartimento se necessario (+ di 1 dipartimento presente)
                this.globals.departmentID = null;
            }
            this.logger.debug('[GLOBAL-SET] setDepartmentFromExternal > END departmentID ::::' + this.globals.departmentID + isValidID);
        }
        //remove default department from list
        this.globals.departments = this.globals.departments?.filter(obj => obj['default'] !== true) ?? []
        if(this.globals.departments && this.globals.departments.length === 1){
            this.setDepartment(this.globals.departments[0])
        }
    }

    /**
     * SET DEPARTMENT:
     * set department selected
     * save department selected in attributes
     * save attributes in this.appStorageService
    */
    setDepartment(department) {
        this.logger.log('[GLOBAL-SET] setDepartment: ', JSON.stringify(department));
        this.globals.setParameter('departmentSelected', department);
        // let attributes = this.globals.attributes;
        let attributes: any = JSON.parse(this.appStorageService.getItem(LOCALSTORAGE_KEYS.ATTRIBUTES));
        if (!attributes) {
            attributes = {
                departmentId: department._id,
                departmentName: department.name
            };
        } else {
            attributes.departmentId = department._id;
            attributes.departmentName = department.name;
        }

        // this.logger.debug('[GLOBAL-SET] setDepartment > department.online_msg: ', department.online_msg);
        // this.logger.debug('[GLOBAL-SET] setDepartment > department.offline_msg: ', department.offline_msg);
        this.logger.debug('[GLOBAL-SET] setDepartment > setAttributes: ', JSON.stringify(attributes));
        this.globals.setParameter('departmentSelected', department);
        this.globals.setParameter('attributes', attributes);
        this.appStorageService.setItem(LOCALSTORAGE_KEYS.ATTRIBUTES, JSON.stringify(attributes));

    }
    // ========= end:: GET DEPARTEMENTS ============//


    // ========= begin:: GET AVAILABLE AGENTS STATUS ============//
    /** setAvailableAgentsStatus
     * verifica se c'è un'agent disponibile
     */
    private setAvailableAgentsStatus(availableAgents) {
        this.globals.setParameter('availableAgentsStatus', false);
        if ( availableAgents === null ) { return; }
        if (availableAgents.length > 0) {
            // this.globals.areAgentsAvailable = true;
            // this.globals.setParameter('areAgentsAvailable', true);
            // this.globals.setParameter('areAgentsAvailableText', this.globals.AGENT_AVAILABLE);
            const arrayAgents = [];
            availableAgents.forEach((element, index: number) => {
                element.imageurl = getImageUrlThumb(element.id);
                arrayAgents.push(element);
                if (index >= 4) { return; }
                // this.logger.debug('[GLOBAL-SET] setAvailableAgentsStatus > index, ' - element->', element);
            });

            // availableAgents.forEach(element => {
            //     element.imageurl = getImageUrlThumb(element.id);
            //     arrayAgents.push(element);
            // });
            // let limit = arrayAgents.length;
            // if (arrayAgents.length > 5) {
            //     limit = 5;
            // }
            this.globals.availableAgents = arrayAgents;
            this.globals.setParameter('availableAgentsStatus', true);
            // this.globals.setParameter('availableAgents', availableAgents);
            // this.logger.debug('[GLOBAL-SET] setAvailableAgentsStatus > element->', this.globals.availableAgents);
            // this.logger.debug('[GLOBAL-SET] setAvailableAgentsStatus > areAgentsAvailable->', this.globals.areAgentsAvailable);
            // this.logger.debug('[GLOBAL-SET] setAvailableAgentsStatus > areAgentsAvailableText->', this.globals.areAgentsAvailableText);
        }

    }
    // ========= end:: GET AVAILABLE AGENTS STATUS ============//


    getProjectParametersById(id: string): Observable<any[]> {
        if(id){
            const API_URL = this.appConfigService.getConfig().apiUrl;
            const url = API_URL + id + '/widgets';
            // console.log('getProjectParametersById: ', url);
            const headers = new HttpHeaders();
            headers.append('Content-Type', 'application/json');
            return this.http.get<any[]>(url, { headers })
        }
    }

    manageLoadingDomains(): boolean {
        const { allowedOnSpecificUrl, allowedOnSpecificUrlList } = this.globals;
        
        if(!allowedOnSpecificUrl){
            return true
        }

        if (!Array.isArray(allowedOnSpecificUrlList) || allowedOnSpecificUrlList.length === 0) {
            console.log('allowedOnSpecificUrl is true and allowedOnSpecificUrlList is empty or not set');
            return true
        }

        function wildcardToRegex(pattern: string): RegExp {
            // Escape caratteri speciali della regex, tranne * che poi sostituiremo
            const escaped = pattern.replace(/[-/\\^+?.()|[\]{}]/g, '\\$&');
            // Sostituisci * con .*
            const regexPattern = '^' + escaped.replace(/\*/g, '.*') + '$';
            return new RegExp(regexPattern);
        }
        
        const currentUrl = this.globals.windowContext.location.href;
        const shouldShow = allowedOnSpecificUrlList.some(pattern => {
            const regex = wildcardToRegex(pattern);
            return regex.test(currentUrl);
        });
        
        // let isAllowedToLoad = !isAllowedUrlInText(this.globals.windowContext.location.origin, this.globals.hideOnSpecificDomainList)
        return shouldShow
    }

}

/**
 * Suggested questions as the home shows them: an array of non-empty strings, trimmed, without
 * duplicates, at most 12. Anything else (a string, objects, numbers) gives no questions.
 */
export function cleanSuggestedQuestions(value: any): string[] {
    if (!Array.isArray(value)) {
        return [];
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of value) {
        if (typeof item !== 'string') continue;
        const text = item.trim();
        if (!text || seen.has(text)) continue;
        seen.add(text);
        out.push(text);
        if (out.length === 12) break;
    }
    return out;
}
