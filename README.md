# ImportCheck

ImportCheck is a local CSV review demo for fictional product data. It previews rows and flags missing values, duplicate SKUs, invalid prices, and invalid stock counts. It does not import or store data.

## Run locally

Use Node.js and npm. Open two terminals in the repository root:

```powershell
npm --prefix api install
npm --prefix api run dev
```

```powershell
npm --prefix web install
npm --prefix web run dev
```

Open the Vite URL printed by the second command (normally `http://localhost:5173`). The web dev server proxies `/api` requests to the local API on port 3001. While the API is unavailable, the page shows a clearly labeled local preview fallback. Once connected, it uses the API response.

## API contract coordination

WEB and API agreed through Concord on `POST http://localhost:3001/api/validate-csv`, multipart form field `file`, and a JSON response containing `rows`, `validCount`, `invalidCount`, and row/field/message errors. Row numbering starts at 2 for the first data row, and each row carries its errors as well as the flattened top-level error list. The API agent handed off the run command (`npm install`, then `npm run dev` from `api/`) and fictional sample input (`sku,name,price,stock` / `FICT-100,Sample Mug,12.5,20`).

## Honest observation

The initial workspace had no files and no visible API session. The API agent appeared in Concord shortly after WEB claimed its scope, so WEB scaffolded only `web/` and this README while waiting for API contract confirmation and a working endpoint.

## Local verification

WEB posted both fictional CSVs through the running Vite `/api` proxy to the API endpoint. A two-row valid file returned **2 valid, 0 invalid, 0 errors**. A four-row mixed file returned **0 valid, 4 invalid, 7 field errors**, covering a missing name, nonnumeric and negative prices, duplicate SKU, fractional and negative stock, and a missing SKU. Both returned HTTP 200. `npm run build` completed successfully in `web/`, and the local Vite page returned HTTP 200.
