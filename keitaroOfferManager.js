// Створення й оновлення оферів та синхронізація affiliate networks із Keitaro.
const KEITARO_API_BASE_URL = 'https://domain.com/admin_api/v1';
const KEITARO_TOKEN_PROPERTY = 'KEITARO_API_TOKEN';
const TECH_PARAMS_SPREADSHEET_PROPERTY = 'TECH_PARAMS_SPREADSHEET_ID';

// Запустіть один раз вручну, щоб налаштувати створення оферів і синхронізацію мереж кожні 6 годин.
function setupKeitaroAutomation() {
  setupEditTrigger();
  setupTechParamsSync();
}

function setupEditTrigger() {
  const handler = 'onEditHandler';
  const triggerExists = ScriptApp.getProjectTriggers().some(
    trigger => trigger.getHandlerFunction() === handler && trigger.getEventType() === ScriptApp.EventType.ON_EDIT
  );

  if (!triggerExists) {
    ScriptApp.newTrigger(handler).forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  }
}

function onEditHandler(e) {
  if (!e || !e.range) return;

  const range = e.range;
  const command = e.value;

  if (
    range.getSheet().getName() !== 'OFFERS' ||
    range.getColumn() !== 13 ||
    range.getNumRows() !== 1 ||
    range.getNumColumns() !== 1 ||
    (command !== 'CREATE' && command !== 'CHANGE')
  ) {
    return;
  }

  const row = range.getRow();
  if (row < 2) return;

  try {
    const sheet = range.getSheet();
    const rowValues = sheet.getRange(row, 1, 1, 13).getValues()[0]; // A:M
    const affiliateNetwork = requiredText(rowValues[3], 'Affiliate Network (D)');
    const affiliateNetworkId = findAffiliateNetworkId(e.source, affiliateNetwork);
    const offerData = buildOfferData(rowValues, affiliateNetworkId);

    if (command === 'CREATE') {
      const createdOffer = sendKeitaroRequest('post', `${KEITARO_API_BASE_URL}/offers`, offerData);
      if (!createdOffer.id) throw new Error('Keitaro не повернув ID створеного офера');
      sheet.getRange(row, 3).setValue(createdOffer.id);
      const now = new Date();
      if (!rowValues[0]) sheet.getRange(row, 1).setValue(now);
      sheet.getRange(row, 2).setValue(now);
      range.setValue('CREATED');
    } else {
      const offerId = positiveNumber(rowValues[2], 'Offer ID (C)');
      sendKeitaroRequest('put', `${KEITARO_API_BASE_URL}/offers/${offerId}`, offerData);
      sheet.getRange(row, 2).setValue(new Date());
      range.setValue('CREATED');
    }

    range.clearNote();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    Logger.log(`Row ${row}: ${message}`);
    range.setValue('DRAFT');
    range.setNote(`Помилка після ${command}: ${message}`);
  }
}

function findAffiliateNetworkId(spreadsheet, affiliateNetwork) {
  const techParamsSheet = spreadsheet.getSheetByName('TECH PARAMS');
  if (!techParamsSheet) throw new Error('Аркуш TECH PARAMS не знайдено');

  const foundCell = techParamsSheet
    .getRange('B:B')
    .createTextFinder(affiliateNetwork)
    .matchCase(false)
    .matchEntireCell(true)
    .findNext();

  if (!foundCell) throw new Error(`Affiliate Network "${affiliateNetwork}" не знайдено в TECH PARAMS`);
  return positiveNumber(techParamsSheet.getRange(foundCell.getRow(), 1).getValue(), 'Affiliate Network ID');
}

function buildOfferData(rowValues, affiliateNetworkId) {
  const affiliateNetwork = requiredText(rowValues[3], 'Affiliate Network (D)');
  const country = requiredText(rowValues[4], 'Country (E)').toUpperCase();
  const offerName = requiredText(rowValues[5], 'Offer name (F)');
  const landing = optionalText(rowValues[6]);
  const cpaRate = positiveNumber(rowValues[7], 'CPA rate (H)');
  const currency = requiredText(rowValues[8], 'Currency (I)').toUpperCase();
  const capPeriod = normalizeCapPeriod(rowValues[10]);
  const actionPayload = requiredText(rowValues[11], 'Offer URL (L)');
  const isUncapped = capPeriod === 'UNCAP';
  const caps = isUncapped ? null : positiveNumber(rowValues[9], 'Cap (J)');

  const offerPart = landing ? `${offerName} / ${landing}` : offerName;
  const capPart = isUncapped ? 'UNCAP' : `CAP-${capPeriod}:${caps} FTD`;
  const offerData = {
    name: `${country} | ${affiliateNetwork} | ${offerPart} | CPA:${cpaRate} ${currency} | ${capPart}`,
    action_payload: actionPayload,
    affiliate_network_id: affiliateNetworkId,
    payout_type: 'CPA',
    payout_auto: true,
    payout_upsell: true,
    offer_type: 'external',
    action_type: 'http',
    state: 'active',
    country: [country],
    conversion_timezone: 'UTC'
  };

  return offerData;
}

function sendKeitaroRequest(method, url, data) {
  const token = PropertiesService.getScriptProperties().getProperty(KEITARO_TOKEN_PROPERTY);
  if (!token) throw new Error(`Додайте API-токен у Script Properties як ${KEITARO_TOKEN_PROPERTY}`);

  const options = {
    method,
    headers: { Authorization: `Bearer ${token}` },
    muteHttpExceptions: true
  };

  if (data !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.payload = JSON.stringify(data);
  }

  const response = UrlFetchApp.fetch(url, options);

  const status = response.getResponseCode();
  const body = response.getContentText();
  if (status < 200 || status >= 300) {
    throw new Error(`Keitaro API ${status}: ${body || 'порожня відповідь'}`);
  }

  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch (_error) {
    throw new Error('Keitaro повернув некоректний JSON');
  }
}

// Виконує першу синхронізацію TECH PARAMS і створює один тригер на кожні 6 годин.
function setupTechParamsSync() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('Відкрийте потрібну Google-таблицю та повторіть запуск');

  PropertiesService.getScriptProperties().setProperty(
    TECH_PARAMS_SPREADSHEET_PROPERTY,
    spreadsheet.getId()
  );

  syncTechParamsFromKeitaro();

  const handler = 'syncTechParamsFromKeitaro';
  ScriptApp.getProjectTriggers()
    .filter(trigger => trigger.getHandlerFunction() === handler)
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger(handler).timeBased().everyHours(6).create();
}

function syncTechParamsFromKeitaro() {
  const spreadsheetId = PropertiesService.getScriptProperties().getProperty(
    TECH_PARAMS_SPREADSHEET_PROPERTY
  );
  if (!spreadsheetId) throw new Error('Спочатку запустіть setupKeitaroAutomation() вручну');

  const networks = sendKeitaroRequest('get', `${KEITARO_API_BASE_URL}/affiliate_networks`);
  const rows = normalizeAffiliateNetworks(networks);
  const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName('TECH PARAMS');
  if (!sheet) throw new Error('Аркуш TECH PARAMS не знайдено');

  sheet.getRange(1, 1, 1, 2).setValues([['Affiliate Network ID', 'Affiliate Network']]);
  const oldRowCount = Math.max(sheet.getLastRow() - 1, 0);
  if (oldRowCount) sheet.getRange(2, 1, oldRowCount, 2).clearContent();
  if (rows.length) sheet.getRange(2, 1, rows.length, 2).setValues(rows);

  console.log(`TECH PARAMS оновлено: ${rows.length} мереж`);
}

function normalizeAffiliateNetworks(networks) {
  if (!Array.isArray(networks)) throw new Error('Keitaro повернув неочікуваний формат мереж');

  return networks
    .filter(network => network && network.state === 'active' && Number(network.id) > 0 && network.name)
    .map(network => [Number(network.id), String(network.name).trim()])
    .sort((a, b) => a[1].localeCompare(b[1]));
}

function requiredText(value, fieldName) {
  const text = optionalText(value);
  if (!text) throw new Error(`Не заповнено ${fieldName}`);
  return text;
}

function optionalText(value) {
  return value == null ? '' : String(value).trim();
}

function positiveNumber(value, fieldName) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) throw new Error(`Некоректне значення ${fieldName}`);
  return number;
}

function normalizeCapPeriod(value) {
  const period = requiredText(value, 'Cap period (K)').toUpperCase();
  const aliases = { D: 'D', DAY: 'D', DAILY: 'D', M: 'M', MONTH: 'M', MONTHLY: 'M', UNCAP: 'UNCAP' };
  if (!aliases[period]) throw new Error('Cap period (K) має бути D, M або UNCAP');
  return aliases[period];
}

// Мінімальна перевірка побудови payload без звернення до Google Sheets або Keitaro.
function testBuildOfferData() {
  const daily = buildOfferData(['', '', 1, 'Network', 'ua', 'Offer', '', 50, 'usd', 100, 'D', 'https://example.com', 'DRAFT'], 7);
  const monthly = buildOfferData(['', '', 1, 'Network', 'de', 'Offer', 'LP', 75, 'eur', 3000, 'M', 'https://example.com', 'DRAFT'], 7);
  const uncapped = buildOfferData(['', '', 1, 'Network', 'pl', 'Offer', '', 40, 'usd', '', 'UNCAP', 'https://example.com', 'DRAFT'], 7);

  if (daily.name !== 'UA | Network | Offer | CPA:50 USD | CAP-D:100 FTD') {
    throw new Error('Daily cap name test failed');
  }
  if (monthly.name !== 'DE | Network | Offer / LP | CPA:75 EUR | CAP-M:3000 FTD') {
    throw new Error('Monthly cap name test failed');
  }
  const apiOnlyFields = ['payout_value', 'payout_currency', 'conversion_cap_enabled', 'daily_cap'];
  if (!uncapped.name.endsWith('UNCAP') || apiOnlyFields.some(field => field in daily || field in monthly || field in uncapped)) {
    throw new Error('Uncapped payload test failed');
  }
}

function testNormalizeAffiliateNetworks() {
  const rows = normalizeAffiliateNetworks([
    { id: '12', name: 'Zeta', state: 'active' },
    { id: 7, name: ' Alpha ', state: 'active' },
    { id: 99, name: 'Archived', state: 'deleted' }
  ]);

  if (JSON.stringify(rows) !== JSON.stringify([[7, 'Alpha'], [12, 'Zeta']])) {
    throw new Error('Affiliate networks normalization test failed');
  }
}
