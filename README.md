# Keitaro Offer Manager

[Українська](#українська) · [English](#english)

## Українська

Скрипт створює та оновлює офери в Keitaro з Google Таблиці, а також автоматично синхронізує список активних affiliate networks.

### Файли

- `keitaroOfferManager.js` — Google Apps Script.
- `Keitaro Offer Manager.xlsx` — шаблон таблиці для імпорту в Google Sheets.

### Що потрібно

- Google-акаунт із доступом до Google Sheets та Apps Script.
- URL вашого Keitaro.
- API-токен Keitaro з правами на офери та affiliate networks.

### Перший запуск

1. Завантажте `Keitaro Offer Manager.xlsx` у Google Drive та відкрийте як Google Таблицю.
2. У таблиці відкрийте **Розширення → Apps Script**.
3. Скопіюйте код із `keitaroOfferManager.js` у файл `Code.gs`.
4. У константі `KEITARO_API_BASE_URL` замініть `https://domain.com` на адресу свого Keitaro. Частину `/admin_api/v1` залиште без змін.
5. В Apps Script відкрийте **Налаштування проєкту → Властивості сценарію** та додайте:
   - властивість: `KEITARO_API_TOKEN`
   - значення: ваш API-токен Keitaro
6. У списку функцій виберіть `setupKeitaroAutomation` і натисніть **Виконати**.
7. Підтвердьте дозволи Google.

Функцію налаштування достатньо запустити один раз. Вона автоматично:

- створить тригер редагування для обробки `CREATE` і `CHANGE`;
- запише ID поточної таблиці у `TECH_PARAMS_SPREADSHEET_ID`;
- одразу завантажить affiliate networks;
- створить синхронізацію affiliate networks кожні 6 годин.

Тригери вручну через інтерфейс Google створювати не потрібно.

### Аркуш OFFERS

Назва аркуша повинна бути саме `OFFERS`.

| Колонка | Поле | Призначення |
|---|---|---|
| A | Created Date | Дата створення офера; заповнюється автоматично |
| B | Updated At | Дата останнього успішного створення або оновлення |
| C | Offer ID | ID офера в Keitaro; після `CREATE` записується автоматично |
| D | Affiliate Network | Точна назва мережі з `TECH PARAMS`, колонка B |
| E | Country | GEO, наприклад `UA`, `DE`, `PL` |
| F | Offer Name | Назва офера |
| G | Landing | Необов'язкова назва лендингу |
| H | CPA Rate | Ставка CPA, додатне число |
| I | Currency | Валюта, наприклад `USD` або `EUR` |
| J | Cap | Розмір капи; для `UNCAP` можна залишити порожнім |
| K | Cap Period | `D` — денна, `M` — місячна, `UNCAP` — без капи |
| L | Offer URL | URL офера, який передається як `action_payload` |
| M | Action | Команда або поточний статус |

### Значення Action

- `DRAFT` — чернетка; скрипт нічого не робить.
- `CREATE` — створити новий офер у Keitaro.
- `CHANGE` — оновити наявний офер; у колонці C має бути `Offer ID`.
- `CREATED` — остання операція завершилася успішно.

Після успішного `CREATE` або `CHANGE` значення автоматично стає `CREATED`. Якщо Keitaro повернув помилку, значення повертається в `DRAFT`, а текст помилки додається як примітка до клітинки Action. Після виправлення даних можна знову вибрати потрібну команду.

### Створення офера

1. Додайте новий рядок на аркуші `OFFERS`.
2. Заповніть колонки D–L. Колонку C залиште порожньою.
3. У колонці M виберіть `CREATE`.
4. Після успішного створення скрипт запише `Offer ID`, дати та статус `CREATED`.

### Оновлення офера

1. Змініть потрібні дані в рядку вже створеного офера.
2. Переконайтеся, що в колонці C є правильний `Offer ID`.
3. У колонці M виберіть `CHANGE`.
4. Після успішного оновлення скрипт змінить `Updated At` і поверне статус `CREATED`.

### Аркуш TECH PARAMS

Синхронізація Keitaro керує лише колонками:

- A — `Affiliate Network ID`;
- B — `Affiliate Network`.

Під час синхронізації старий вміст A:B замінюється актуальним списком активних мереж. Інші колонки, наприклад списки Action, Country, Currency та Cap Period, скрипт не очищає.

Для зручності в Google Sheets можна налаштувати списки **Дані → Перевірка даних → Випадний список із діапазону**:

- `OFFERS!D2:D` → `'TECH PARAMS'!B2:B`
- `OFFERS!E2:E` → `'TECH PARAMS'!F2:F`
- `OFFERS!I2:I` → `'TECH PARAMS'!H2:H`
- `OFFERS!K2:K` → `'TECH PARAMS'!J2:J`
- `OFFERS!M2:M` → `'TECH PARAMS'!D2:D`

### Формат назви офера

Скрипт формує назву автоматично:

```text
GEO | Affiliate Network | Offer / Landing | CPA:rate currency | CAP-D:value FTD
```

Для місячної капи використовується `CAP-M`, а без капи — `UNCAP`.

Денна або місячна капа не передається в окремі API-поля, а використовується лише в назві офера, оскільки стандартний Keitaro не має потрібного cap tracker для такого сценарію. Група `GAMBLING` також не призначається.

### Перевірка та типові помилки

- **Додайте API-токен** — перевірте властивість `KEITARO_API_TOKEN`.
- **Affiliate Network не знайдено** — виберіть точну назву з `TECH PARAMS!B:B`.
- **Offer ID обов'язковий для CHANGE** — перевірте колонку C.
- **Cap period має бути D, M або UNCAP** — виправте колонку K.
- Якщо змінили структуру таблиці або порядок колонок, поверніть структуру A:M, описану вище.

---

## English

This script creates and updates Keitaro offers from Google Sheets and automatically synchronizes the list of active affiliate networks.

### Files

- `keitaroOfferManager.js` — Google Apps Script.
- `Keitaro Offer Manager.xlsx` — workbook template to import into Google Sheets.

### Requirements

- A Google account with access to Google Sheets and Apps Script.
- Your Keitaro URL.
- A Keitaro API token with access to offers and affiliate networks.

### Initial setup

1. Upload `Keitaro Offer Manager.xlsx` to Google Drive and open it as a Google Sheet.
2. Open **Extensions → Apps Script** from the spreadsheet.
3. Copy the contents of `keitaroOfferManager.js` into `Code.gs`.
4. In `KEITARO_API_BASE_URL`, replace `https://domain.com` with your Keitaro address. Keep `/admin_api/v1` unchanged.
5. In Apps Script, open **Project Settings → Script Properties** and add:
   - property: `KEITARO_API_TOKEN`
   - value: your Keitaro API token
6. Select `setupKeitaroAutomation` in the function list and click **Run**.
7. Approve the requested Google permissions.

Run the setup function only once. It automatically:

- creates the edit trigger that handles `CREATE` and `CHANGE`;
- stores the current spreadsheet ID as `TECH_PARAMS_SPREADSHEET_ID`;
- performs the first affiliate network sync;
- schedules affiliate network synchronization every 6 hours.

You do not need to create triggers manually in the Google interface.

### OFFERS sheet

The sheet name must be exactly `OFFERS`.

| Column | Field | Purpose |
|---|---|---|
| A | Created Date | Offer creation date; filled automatically |
| B | Updated At | Date of the last successful create or update operation |
| C | Offer ID | Keitaro offer ID; filled automatically after `CREATE` |
| D | Affiliate Network | Exact network name from column B of `TECH PARAMS` |
| E | Country | GEO code such as `UA`, `DE`, or `PL` |
| F | Offer Name | Offer name |
| G | Landing | Optional landing page name |
| H | CPA Rate | CPA rate as a positive number |
| I | Currency | Currency such as `USD` or `EUR` |
| J | Cap | Cap amount; may be empty for `UNCAP` |
| K | Cap Period | `D` for daily, `M` for monthly, or `UNCAP` |
| L | Offer URL | Offer URL sent as `action_payload` |
| M | Action | Command or current status |

### Action values

- `DRAFT` — draft; the script does nothing.
- `CREATE` — create a new Keitaro offer.
- `CHANGE` — update an existing offer; column C must contain its `Offer ID`.
- `CREATED` — the last operation completed successfully.

After a successful `CREATE` or `CHANGE`, Action automatically becomes `CREATED`. If Keitaro returns an error, Action is reset to `DRAFT` and the error is added as a note to the Action cell. Fix the data and select the command again to retry.

### Creating an offer

1. Add a row to the `OFFERS` sheet.
2. Fill columns D–L and leave column C empty.
3. Select `CREATE` in column M.
4. After success, the script writes the Offer ID, timestamps, and `CREATED` status.

### Updating an offer

1. Edit the required values in an existing offer row.
2. Make sure column C contains the correct `Offer ID`.
3. Select `CHANGE` in column M.
4. After success, the script updates `Updated At` and resets the status to `CREATED`.

### TECH PARAMS sheet

The Keitaro synchronization manages only:

- column A — `Affiliate Network ID`;
- column B — `Affiliate Network`.

Each synchronization replaces the old A:B content with the current list of active networks. Other columns, including Action, Country, Currency, and Cap Period lists, are not cleared.

For convenient dropdowns in Google Sheets, use **Data → Data validation → Dropdown from a range**:

- `OFFERS!D2:D` → `'TECH PARAMS'!B2:B`
- `OFFERS!E2:E` → `'TECH PARAMS'!F2:F`
- `OFFERS!I2:I` → `'TECH PARAMS'!H2:H`
- `OFFERS!K2:K` → `'TECH PARAMS'!J2:J`
- `OFFERS!M2:M` → `'TECH PARAMS'!D2:D`

### Generated offer name

The script builds the name automatically:

```text
GEO | Affiliate Network | Offer / Landing | CPA:rate currency | CAP-D:value FTD
```

Monthly caps use `CAP-M`; offers without a cap use `UNCAP`.

SPA is not sent to Keitaro. Daily or monthly caps are also not sent as separate API fields; the cap is used only in the offer name because standard Keitaro does not provide the required cap tracker for this workflow. The script does not assign the offer to the `GAMBLING` group.

### Troubleshooting

- **Add the API token** — verify the `KEITARO_API_TOKEN` Script Property.
- **Affiliate Network not found** — select the exact name from `TECH PARAMS!B:B`.
- **Offer ID is required for CHANGE** — check column C.
- **Cap period must be D, M, or UNCAP** — correct column K.
- If the sheet layout or column order was changed, restore the A:M structure described above.
