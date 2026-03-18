const defaultReferrals = [
    { id: 1, name: "Загальний аналіз сечі", room: "каб 109", hours: "8:00-9:30" },
    { id: 2, name: "Загальний аналіз крові", room: "каб 109", hours: "8:00-9:30" },
    { id: 3, name: "Аналіз крові на глюкозу", room: "каб 109", hours: "8:00-9:30" },
    { id: 4, name: "Аналіз крові на холестерин", room: "каб 109", hours: "8:00-9:30" },
    { id: 5, name: "ЕКГ", room: "каб 110", hours: "8:00-12:00" }
];

let state = {
    appMode: 'referrals', // 'referrals' | 'textdoc'
    customText: '',
    customCopies: 1,
    referrals: defaultReferrals.map(r => ({ ...r, selected: false, copies: 1 })),
    format: "A6", // A6, A5, A4
    patientData: "",
    headerText: `КНП "ЦПМСД м. Павлоград"ПМР\nм. Павлоград, вул. Соборна, 115`,
    footerText: `Іванов І.І.`
};

// DOM Elements
const referralsListEl = document.getElementById('referralsList');
const patientDataEl = document.getElementById('patientData');
const formatRadios = document.querySelectorAll('input[name="paperFormat"]');
const summaryDocsEl = document.getElementById('summaryDocs');
const summaryDocsPerSheetEl = document.getElementById('summaryDocsPerSheet');
const summarySheetsEl = document.getElementById('summarySheets');
const summaryFormatEl = document.getElementById('summaryFormat');
const generatePrintBtn = document.getElementById('generatePrintBtn');
const printContainer = document.getElementById('printContainer');

const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const headerTextEl = document.getElementById('headerText');
const footerTextEl = document.getElementById('footerText');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const referralsSettingsListEl = document.getElementById('referralsSettingsList');

const appModeRadios = document.querySelectorAll('input[name="appMode"]');
const referralsSection = document.getElementById('referralsSection');
const textdocSection = document.getElementById('textdocSection');
const customTextContentEl = document.getElementById('customTextContent');
const customTextCopiesEl = document.getElementById('customTextCopies');
const formatEReferralBtn = document.getElementById('formatEReferralBtn');

// Storage
function saveSettingsToStorage() {
    const settings = {
        headerText: state.headerText,
        footerText: state.footerText,
        referrals: state.referrals.map(r => ({id: r.id, room: r.room, hours: r.hours}))
    };
    localStorage.setItem('mfp_settings', JSON.stringify(settings));
}

function loadSettingsFromStorage() {
    const saved = localStorage.getItem('mfp_settings');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            if (parsed.headerText !== undefined) state.headerText = parsed.headerText;
            if (parsed.footerText !== undefined) state.footerText = parsed.footerText;
            if (parsed.referrals) {
                parsed.referrals.forEach(pr => {
                    const ref = state.referrals.find(r => r.id === pr.id);
                    if (ref) {
                        ref.room = pr.room;
                        ref.hours = pr.hours;
                    }
                });
            }
        } catch(e) {}
    }
}

// Initialize
function init() {
    loadSettingsFromStorage();
    state.patientData = patientDataEl.value;
    updatePatientHelper();

    renderReferralsList();
    updateSummary();

    // Event Listeners
    appModeRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            if (e.target.checked) {
                state.appMode = e.target.value;
                if (state.appMode === 'referrals') {
                    referralsSection.style.display = 'block';
                    textdocSection.style.display = 'none';
                } else {
                    referralsSection.style.display = 'none';
                    textdocSection.style.display = 'block';
                }
                updateSummary();
            }
        });
    });

    customTextContentEl.addEventListener('input', (e) => {
        state.customText = e.target.value;
        updateSummary(); // update state if text is typed to enable/disable print btn
    });

    customTextCopiesEl.addEventListener('change', (e) => {
        let num = parseInt(e.target.value, 10);
        if (isNaN(num) || num < 1) num = 1;
        state.customCopies = num;
        updateSummary();
    });
    
    if (formatEReferralBtn) {
        formatEReferralBtn.addEventListener('click', () => {
            const raw = customTextContentEl.value;
            if (!raw.trim()) return;
            
            const lines = raw.split('\n');
            const referralsParsed = {};
            let currentService = null;
            
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) continue;
                
                let nextIdx = i + 1;
                while (nextIdx < lines.length && !lines[nextIdx].trim()) {
                    nextIdx++;
                }
                
                if (nextIdx < lines.length && lines[nextIdx].trim() === 'Пріоритет') {
                    currentService = line;
                }
                
                const idMatch = line.match(/\b([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})\b/);
                if (idMatch && currentService) {
                    const id = idMatch[1];
                    if (!referralsParsed[id]) referralsParsed[id] = [];
                    if (!referralsParsed[id].includes(currentService)) {
                        referralsParsed[id].push(currentService);
                    }
                    currentService = null;
                }
            }
            
            if (Object.keys(referralsParsed).length === 0) {
                showToast("Не вдалося автоматично знайти номери направлень та послуги в тексті.");
                return;
            }
            
            const junkExact = [
                "активне", "нове", "пріоритет", "планове", "№ групи направлень", "№ направлення",
                "№ електронного направлення", "синхронізація", "синхронізовано з есоз",
                "категорія", "лабораторна діагностика", "візуалізація", "консультація",
                "програма", "програма медичних гарантій", "детальніше", "погасити",
                "пацієнт", "вік", "стать"
            ];
            
            const parsedServiceNames = new Set();
            for (const services of Object.values(referralsParsed)) {
                services.forEach(s => parsedServiceNames.add(s));
            }
            
            const preservedLines = [];
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const trimmed = line.trim();
                const lower = trimmed.toLowerCase();
                
                if (!trimmed) {
                    preservedLines.push(line);
                    continue;
                }
                
                if (junkExact.includes(lower)) continue;
                if (/\b[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}\b/.test(trimmed)) continue;
                if (parsedServiceNames.has(trimmed)) continue;
                
                preservedLines.push(line);
            }
            
            let cleanedPreserved = preservedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
            let result = cleanedPreserved ? cleanedPreserved + '\n\n' : '';
            
            for (const [id, services] of Object.entries(referralsParsed)) {
                result += `**${id}**\n`;
                services.forEach(s => {
                    result += `* ${s}\n`;
                });
                result += `\n`;
            }
            
            customTextContentEl.value = result.trim();
            state.customText = result.trim();
            updateSummary();
            showToast("Електронні направлення відформатовано. Ваш текст збережено!");
        });
    }

    patientDataEl.addEventListener('input', (e) => {
        state.patientData = e.target.value;
        updatePatientHelper();
    });

    formatRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            if (e.target.checked) {
                state.format = e.target.value;
                updateSummary();
            }
        });
    });

    generatePrintBtn.addEventListener('click', generateDocsAndPrint);

    // Modal
    settingsBtn.addEventListener('click', () => {
        renderSettingsModal();
        settingsModal.classList.add('show');
    });
    
    saveSettingsBtn.addEventListener('click', () => {
        state.headerText = headerTextEl.value;
        state.footerText = footerTextEl.value;
        
        state.referrals.forEach((ref, index) => {
            const roomEl = document.getElementById(`refRoom_${index}`);
            const hoursEl = document.getElementById(`refHours_${index}`);
            if (roomEl) ref.room = roomEl.value.trim();
            if (hoursEl) ref.hours = hoursEl.value.trim();
        });
        
        saveSettingsToStorage();
        settingsModal.classList.remove('show');
    });
    settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) settingsModal.classList.remove('show');
    });
}

function renderSettingsModal() {
    headerTextEl.value = state.headerText;
    footerTextEl.value = state.footerText;
    
    if (referralsSettingsListEl) {
        referralsSettingsListEl.innerHTML = '';
        state.referrals.forEach((ref, index) => {
            const div = document.createElement('div');
            div.style.marginBottom = '10px';
            div.style.paddingBottom = '10px';
            div.style.borderBottom = '1px dashed #eee';
            
            div.innerHTML = `
                <div style="font-weight: 500; font-size: 0.9rem; margin-bottom: 5px;">${escapeHtml(ref.name)}</div>
                <div style="display: flex; gap: 10px;">
                    <input type="text" id="refRoom_${index}" value="${escapeHtml(ref.room || '')}" placeholder="Кабінет (напр. каб 109)" style="flex: 1; padding: 6px; font-size: 0.85rem;">
                    <input type="text" id="refHours_${index}" value="${escapeHtml(ref.hours || '')}" placeholder="Години (напр. 8:00-9:30)" style="flex: 1; padding: 6px; font-size: 0.85rem;">
                </div>
            `;
            referralsSettingsListEl.appendChild(div);
        });
    }
}

function renderReferralsList() {
    referralsListEl.innerHTML = '';
    state.referrals.forEach((ref, index) => {
        const itemEl = document.createElement('div');
        itemEl.className = `referral-item ${ref.selected ? 'active' : ''}`;

        itemEl.innerHTML = `
            <div class="referral-info" onclick="toggleReferral(${index})">
                <input type="checkbox" ${ref.selected ? 'checked' : ''} onclick="event.stopPropagation(); toggleReferral(${index});">
                <span>${ref.name}</span>
            </div>
            <div class="copies-input">
                <label>Копій</label>
                <input type="number" min="1" max="20" value="${ref.copies}" onchange="updateCopies(${index}, this.value)" title="Кількість копій">
            </div>
        `;
        referralsListEl.appendChild(itemEl);
    });
}

window.toggleReferral = function (index) {
    state.referrals[index].selected = !state.referrals[index].selected;
    renderReferralsList();
    updateSummary();
};

window.updateCopies = function (index, value) {
    let num = parseInt(value, 10);
    if (isNaN(num) || num < 1) num = 1;
    state.referrals[index].copies = num;
    updateSummary();
};

function getDocsPerSheet(format) {
    switch (format) {
        case 'A6': return 1;
        case 'A5': return 2;
        case 'A4': return 4;
        default: return 1;
    }
}

function updateSummary() {
    let totalSelectedDocs = 0;

    if (state.appMode === 'referrals') {
        totalSelectedDocs = state.referrals
            .filter(r => r.selected)
            .reduce((sum, r) => sum + r.copies, 0);
    } else {
        totalSelectedDocs = state.customText.trim() ? state.customCopies : 0;
    }

    const docsPerSheet = getDocsPerSheet(state.format);
    const requiredSheets = Math.ceil(totalSelectedDocs / docsPerSheet);

    summaryDocsEl.textContent = totalSelectedDocs;
    summaryDocsPerSheetEl.textContent = docsPerSheet;
    summarySheetsEl.textContent = requiredSheets;
    summaryFormatEl.textContent = state.format;

    generatePrintBtn.disabled = totalSelectedDocs === 0;
    if (totalSelectedDocs === 0) {
        generatePrintBtn.style.opacity = '0.5';
        generatePrintBtn.style.cursor = 'not-allowed';
    } else {
        generatePrintBtn.style.opacity = '1';
        generatePrintBtn.style.cursor = 'pointer';
    }
}

function parsePatientData(dataStr) {
    const lines = dataStr.split('\n').map(l => l.trim()).filter(l => l);
    return {
        name: lines[0] || "",
        birthDate: lines[1] || "",
        address: lines[2] || "",
        other: lines.slice(3).join(', ')
    };
}

function createDocHtml(patient, titleHtml, bodyContentHtml, isCustomText = false, referral = null) {
    let fullHeaderText = state.headerText;
    if (!isCustomText && referral) {
        if (referral.room) fullHeaderText += ` ${referral.room}`;
        if (referral.hours) fullHeaderText += `\nГодини прийому: ${referral.hours}`;
    }

    let formattedHeader = fullHeaderText.split('\n').map(line => {
        if (line.toLowerCase().includes('годин') || /\d{1,2}:\d{2}/.test(line)) {
            return `<strong>${escapeHtml(line)}</strong>`;
        }
        return escapeHtml(line);
    }).join('\n');

    const patientNameHtml = patient.name ? `<div class="doc-patient-name">${escapeHtml(patient.name.toUpperCase())}</div>` : '';
    
    let detailsArr = [];
    if (patient.birthDate) detailsArr.push(`<strong>Дата народження:</strong> ${escapeHtml(patient.birthDate)}`);
    if (patient.address) detailsArr.push(`<strong>Адреса:</strong> ${escapeHtml(patient.address)}`);
    if (patient.other) detailsArr.push(`<strong>Додатково:</strong> ${escapeHtml(patient.other)}`);
    const detailsHtml = detailsArr.length > 0 ? `<div class="doc-patient-details">${detailsArr.join('<br>')}</div>` : '';

    if (isCustomText) {
        const today = new Date();
        const dateStr = today.toLocaleDateString('uk-UA'); // e.g. 18.03.2026
        const customNameHtml = patient.name ? `<div class="doc-patient-name" style="margin-bottom: 15px;">Пацієнт: ${escapeHtml(patient.name.toUpperCase())}</div>` : '';
        
        return `
            <div class="print-doc">
                <div class="doc-body">
                    ${customNameHtml}
                    ${bodyContentHtml}
                </div>
                <div class="doc-footer" style="display: flex; justify-content: space-between;">
                    <span style="font-weight: normal; font-size: 10pt;">Дата: ${dateStr}</span>
                    <span>Лікар: ${state.footerText.trim() ? escapeHtml(state.footerText) : ''}</span>
                </div>
            </div>
        `;
    }

    return `
        <div class="print-doc">
            <div class="doc-header">${formattedHeader}</div>
            <div class="doc-title">${titleHtml}</div>
            <div class="doc-body">
                ${patientNameHtml}
                ${detailsHtml}
                ${bodyContentHtml}
            </div>
            ${state.footerText.trim() ? `<div class="doc-footer">Лікар: ${escapeHtml(state.footerText)}</div>` : ''}
            <div class="doc-form-info">Згідно форми 200/о затверджено МОЗ України від 04.01.2001 №1</div>
        </div>
    `;
}

function updatePatientHelper() {
    const lines = state.patientData.split('\n').map(l => l.trim()).filter(l => l);
    
    const helpLine1 = document.getElementById('helpLine1');
    const helpLine2 = document.getElementById('helpLine2');
    const helpLine3 = document.getElementById('helpLine3');
    const helpLine4 = document.getElementById('helpLine4');
    
    if (!lines[0]) {
        helpLine1.style.color = '#e74c3c';
        helpLine1.textContent = '1-й рядок: ПІБ (не буде надруковано)';
    } else {
        helpLine1.style.color = '';
        helpLine1.textContent = '1-й рядок: ПІБ';
    }
    
    if (!lines[1]) {
        helpLine2.style.color = '#e74c3c';
        helpLine2.textContent = '2-й рядок: Дата народження (не буде надруковано)';
    } else {
        helpLine2.style.color = '';
        helpLine2.textContent = '2-й рядок: Дата народження';
    }
    
    if (!lines[2]) {
        helpLine3.style.color = '#e74c3c';
        helpLine3.textContent = '3-й рядок: Адреса (не буде надруковано)';
    } else {
        helpLine3.style.color = '';
        helpLine3.textContent = '3-й рядок: Адреса';
    }
    
    if (lines.length > 3) {
        helpLine4.style.display = 'inline';
    } else {
        helpLine4.style.display = 'none';
    }
}

function parseMarkdownList(text) {
    const lines = text.split('\n');
    let html = '';
    let inList = false;

    lines.forEach(line => {
        let trimmed = line.trim();
        
        if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
            if (inList) { html += '</ul>'; inList = false; }
            let content = trimmed.substring(2, trimmed.length - 2);
            html += `<p style="margin-top: 10px; margin-bottom: 5px;"><strong>${escapeHtml(content)}</strong></p>`;
        }
        else if (trimmed.startsWith('+') || trimmed.startsWith('*')) {
            if (!inList) {
                html += '<ul class="custom-list">';
                inList = true;
            }
            let content = trimmed.replace(/^[\+\*]\s*/, '');
            html += `<li>${escapeHtml(content)}</li>`;
        } else {
            if (inList) {
                html += '</ul>';
                inList = false;
            }
            if (trimmed !== '') {
                html += `<p>${escapeHtml(line)}</p>`;
            } else {
                html += '<br>';
            }
        }
    });

    if (inList) {
        html += '</ul>';
    }

    return html;
}

function generateDocsAndPrint() {
    const patient = parsePatientData(state.patientData);
    let docsHtmlList = [];

    if (state.appMode === 'referrals') {
        const selectedReferrals = state.referrals.filter(r => r.selected);
        if (selectedReferrals.length === 0) {
            alert("Будь ласка, виберіть хоча б одне направлення.");
            return;
        }

        selectedReferrals.forEach(ref => {
            for (let i = 0; i < ref.copies; i++) {
                docsHtmlList.push(createDocHtml(patient, `Направлення<br>${escapeHtml(ref.name)}`, ``, false, ref));
            }
        });
    } else {
        if (!state.customText.trim()) {
            alert("Будь ласка, введіть текст документа.");
            return;
        }
        for (let i = 0; i < state.customCopies; i++) {
            docsHtmlList.push(createDocHtml(patient, ``, `
                <div class="doc-custom-text">${parseMarkdownList(state.customText)}</div>
            `, true));
        }
    }

    const docsPerSheet = getDocsPerSheet(state.format);
    let sheetsHtml = '';

    for (let i = 0; i < docsHtmlList.length; i += docsPerSheet) {
        const sheetDocs = docsHtmlList.slice(i, i + docsPerSheet);
        sheetsHtml += `
            <div class="print-sheet format-${state.format}">
                ${sheetDocs.join('')}
            </div>
        `;
    }

    printContainer.innerHTML = sheetsHtml;

    // Trigger Print
    setTimeout(() => {
        window.print();
    }, 100);
}

function escapeHtml(unsafe) {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

init();
