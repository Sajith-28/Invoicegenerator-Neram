# Madras Hour invoice generator

Reads a Google Sheet, finds customers who have paid but have no invoice sent, and creates their PDF invoices with the next serial numbers. It never changes the sheet.

## Use it

1. In Google Sheets, click **Share** and set General access to **Anyone with the link**, **Viewer**.
2. Paste the sheet link in the app and press **Check sheet**. The browser remembers the link.
3. Press **Create invoices** and download the PDFs.
4. After sending them, mark them as sent in the sheet, so the next numbers are correct.

## Run on localhost

- Windows: double-click `start-windows.bat`. Nothing to install.
- Mac or Linux: `npm start`, then open http://localhost:3000. Needs Node.js 18 or newer.

## Deploy on Vercel

Import this repository in Vercel and press **Deploy**. `vercel.json` holds the settings.

## Change it

Edit the files in `source/`, then run `python3 source/build.py`. It rebuilds `public/index.html`, which is the whole app in one page. `api/sheet.js` fetches the sheet from Google.

Never commit customer sheets or invoices. `.gitignore` blocks Excel, CSV, PDF and ZIP files.

Fonts: Montserrat (SIL Open Font License) and Aileron (CC0).
