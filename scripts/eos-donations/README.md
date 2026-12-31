# E.O. Smith Science Club donation log

The page is `mockups/glass/eos/index.html`, served at `yafeekhan.com/eos/`. Donations go to a private Google Sheet.

## Connect the sheet

1. Create a Google Sheet in the account that should own the donor details.
2. Open **Extensions > Apps Script**, replace the contents with `Code.gs`, and save.
3. Choose **Deploy > New deployment > Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Deploy and approve access.
4. Copy the web app URL (it ends in `/exec`) into `ENDPOINT` in the page.
5. Open the page, log a test donation, then delete its row from the sheet.

Keep the sheet itself private: it holds names, emails and phone numbers.

## Running it

- To take an entry off the public list, type `yes` in its **Hide** column.
- Amounts are what donors say they are giving. The page takes no payment, so check them against money received.
- After editing `Code.gs`, use **Deploy > Manage deployments > Edit > New version** to keep the same URL.
