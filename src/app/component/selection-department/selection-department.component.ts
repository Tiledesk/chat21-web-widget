import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, OnInit, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { Globals } from '../../utils/globals';

import { AppStorageService } from 'src/chat21-core/providers/abstract/app-storage.service';
import { LoggerService } from 'src/chat21-core/providers/abstract/logger.service';
import { DepartmentModel } from 'src/models/department';
import { LOCALSTORAGE_KEYS } from 'src/app/utils/constants';
import { CustomTranslateService } from 'src/chat21-core/providers/custom-translate.service';
import { openPoweredByLink, translatedLabel } from 'src/app/utils/utils';

@Component({
    selector: 'chat-selection-department',
    templateUrl: './selection-department.component.html',
    styleUrls: ['./selection-department.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})

export class SelectionDepartmentComponent implements OnInit, AfterViewInit {
    @ViewChild('afSelectionDepartment') private afSelectionDepartment: ElementRef;

    // ========= begin:: Input/Output values ===========//
    @Output() onDepartmentSelected = new EventEmitter<any>();
    @Output() onClose = new EventEmitter();
    @Output() onCloseWidget = new EventEmitter();   // the close button of the bar: closes the panel
    @Output() onOpen = new EventEmitter();
    @Output() onBeforeDepartmentsFormRender = new EventEmitter();
    // @Input() token: string;
    // ========= end:: Input/Output values ===========//

    // ========= begin:: component variables ======= //
    departments: DepartmentModel[];
    translationMap: Map<string, string>;
    openPoweredByLink = openPoweredByLink;
    label = (key: string, fallback = '') => translatedLabel(this.translationMap, key, fallback);
    private logger: LoggerService = LoggerInstance.getInstance();
    // isLogged: boolean;
    // projectid: string;
    // ========= end:: component variables ======= //

    constructor(
        private elementRef: ElementRef,
        public g: Globals,
        public appStorageService: AppStorageService,
        private customTranslateService: CustomTranslateService,
    ) {
    }

    ngOnInit() {
        this.logger.debug('[SELECT-DEP] ngOnInit');
        this.translationMap = this.customTranslateService.translateLanguage(['DEPARTMENT_TITLE', 'DEPARTMENT_SUBTITLE']);
        this.elementRef.nativeElement.querySelector('#chat21-selection-department').style.setProperty('--backgroundColor', this.g.themeForegroundColor);
        this.elementRef.nativeElement.querySelector('#chat21-selection-department').style.setProperty('--textColor', this.g.themeColor);
        this.elementRef.nativeElement.querySelector('#chat21-selection-department').style.setProperty('--hoverBackgroundColor', this.g.themeColor);
        this.elementRef.nativeElement.querySelector('#chat21-selection-department').style.setProperty('--hoverTextColor', this.g.themeForegroundColor);
        
        if ( this.g.departments && this.g.departments.length > 0 ) {
            if (this.g.windowContext && this.g.windowContext.tiledesk && this.g.windowContext.tiledesk['beforeDepartmentsFormRender'] ) {
                this.departments = this.g.departments;
                this.departments = this.g.windowContext.tiledesk['beforeDepartmentsFormRender'](this.g.departments);
                // console.log('departments: ', this.departments);
            } else {
                this.departments = JSON.parse(JSON.stringify(this.g.departments));
                this.triggerOnbeforeDepartmentsFormRender();
            }
        }
    }

    ngAfterViewInit() {
        setTimeout(() => {
            if (this.afSelectionDepartment) {
                this.afSelectionDepartment.nativeElement.focus();
            }
        }, 1000);
    }


    // initDepartments() {
    //      that.g.wdLog(['initDepartments ::::', this.g.departments);
    //     if (this.g.departments.length === 1) {
    //         // DEPARTMENT DEFAULT SEMPRE PRESENTE
    //          that.g.wdLog(['DEPARTMENT DEFAULT ::::', this.g.departments[0]);
    //         this.setDepartment(this.g.departments[0]);
    //     } else if (this.g.departments.length === 2) {
    //         // UN SOLO DEPARTMENT
    //          that.g.wdLog(['DEPARTMENT FIRST ::::', this.g.departments[1]);
    //         this.setDepartment(this.g.departments[1]);
    //     } else if (this.g.departments.length > 2) {
    //         let i = 0;
    //         this.g.departments.forEach(department => {
    //             if (department['default'] === true) {
    //                 this.g.departments.splice(i, 1);
    //                 return;
    //             }
    //             i++;
    //         });
    //         this.openPage();
    //     } else {
    //         // DEPARTMENT DEFAULT NON RESTITUISCE RISULTATI !!!!
    //     }
    // }

    /**
     *
    */
    setDepartment(department: any) {
        this.g.setParameter('departmentSelected', department);
        if (this.g.attributes) {
            const attributes = this.g.attributes;
            this.g.setAttributeParameter('departmentId', department._id);
            this.g.setAttributeParameter('departmentName', department.name);
            // attributes.departmentId = department._id;
            // attributes.departmentName = department.name;
            // this.g.setParameter('attributes', attributes);
            this.appStorageService.setItem(LOCALSTORAGE_KEYS.ATTRIBUTES, JSON.stringify(attributes));
            this.logger.debug('[SELECT-DEP] setDepartment: attributes', JSON.stringify(attributes));
        }
        // this.closePage();
    }


    // /**
    //  * recupero elenco dipartimenti
    //  * - recupero il token fisso
    //  * - mi sottoscrivo al servizio
    //  * - se c'è un solo dipartimento la setto di default
    //  * - altrimenti visualizzo la schermata di selezione del dipartimento
    // */
    // getMongDbDepartments() {
    //     const that = this;
    //      that.g.wdLog(['getMongDbDepartments ::::', this.g.projectid);
    //     this.messagingService.getMongDbDepartments( this.g.projectid )
    //     .subscribe(response => {
    //         that.departments = response;
    //         if (that.departments.length === 1) {
    //             // DEPARTMENT DEFAULT SEMPRE PRESENTE
    //             that.onSelectDepartment(that.departments[0]);
    //         } else if (that.departments.length === 2) {
    //             // UN SOLO DEPARTMENT
    //             that.onSelectDepartment(that.departments[1]);
    //         } else if (that.departments.length > 2) {
    //             let i = 0;
    //             that.departments.forEach(department => {
    //                 if (department['default'] === true) {
    //                     that.departments.splice(i, 1);
    //                     return;
    //                 }
    //                 i++;
    //             });
    //         } else {
    //             // DEPARTMENT DEFAULT NON RESTITUISCE RISULTATI
    //         }
    //         // that.isLogged = true;
    //     },
    //     errMsg => {
    //          that.g.wdLog(['http ERROR MESSAGE', errMsg);
    //         // that.isLogged = false;
    //     },
    //     () => {
    //             //  that.g.wdLog(['API ERROR NESSUNO');
    //             // attivo pulsante aprichat!!!!!
    //     });
    // }




    // ========= begin:: ACTIONS ============//
    onSelectDepartment(department) {
        this.logger.debug('[SELECT-DEP] onSelectDepartment: ', department);
        this.setDepartment(department);
        this.onDepartmentSelected.emit(department);
    }

    openPage() {
        this.logger.debug('[SELECT-DEP] openPage ');
        this.onOpen.emit();
    }

    closePage() {
        this.logger.debug('[SELECT-DEP] closePage');
        this.onClose.emit();
    }

    closeWidget() {
        this.logger.debug('[SELECT-DEP] closeWidget');
        this.onCloseWidget.emit();
    }

    @HostListener('keydown.escape', ['$event'])
    onEscape(event: Event){
        event.preventDefault();
        event.stopPropagation();
        this.closePage();
    }

    cancelPage() {
        this.logger.debug('[SELECT-DEP] cancelPage');
        this.g.newConversationStart = false;
        this.onClose.emit();
    }
    // ========= end:: ACTIONS ============//


    // ========= START:: TRIGGER FUNCTIONS ============//
    private triggerOnbeforeDepartmentsFormRender() {
        this.onBeforeDepartmentsFormRender.emit(this.departments)
        // this.logger.printDebug(' ---------------- beforeDepartmentsFormRender ---------------- ', this.departments]);
        // const onOpen = new CustomEvent('onBeforeDepartmentsFormRender', { detail: { departments: this.departments } });
        // const windowContext = this.g.windowContext;
        // if (windowContext.tiledesk && windowContext.tiledesk.tiledeskroot) {
        //     windowContext.tiledesk.tiledeskroot.dispatchEvent(onOpen);
        //     this.g.windowContext = windowContext;
        // } else {
        //     this.el.nativeElement.dispatchEvent(onOpen);
        // }
    }
    // ========= END:: TRIGGER FUNCTIONS ============//
}
