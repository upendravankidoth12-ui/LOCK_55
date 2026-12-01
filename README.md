# NEXLOCK website

A responsive login + smart-lock dashboard for your ESP32 / RC522 / Blynk project.

## Included
- Login page and protected dashboard
- Admin and team-member roles (team members can use lock controls)
- Door lock / unlock controls
- RFID status display
- English browser voice confirmation
- Blynk connection through the server (your Blynk token is never sent to the browser)
- Ready for Render deployment

## Important before deployment
This website is the web dashboard. It does not replace your ESP32 firmware. Your ESP32 must already receive the Blynk virtual pin command and operate the relay safely.

### 1. Confirm your Blynk virtual pins
The defaults in this project are:
- `V0`: door lock command/status. `0 = locked`, `1 = unlocked`
- `V1`: RFID status/value

If your ESP32 sketch uses different virtual pins or opposite values, update the Render environment variables or adjust the mapping in `server.js`. The website sends `V0=0` for locked and `V0=1` for unlocked.

Your ESP32 firmware must use the same mapping. Do not connect the solenoid directly to the ESP32 pin; use a correctly rated relay/driver and suitable power supply.

### 2. Create team accounts
In Render, set `USERS_JSON` to a JSON array. Example (replace all passwords with strong unique passwords):
```json
[
  {"username":"admin","password":"ChangeThisAdminPassword!","role":"admin"},
  {"username":"member1","password":"ChangeThisMemberPassword!","role":"member"},
  {"username":"member2","password":"AnotherStrongPassword!","role":"member"}
]
```
Add up to 10 accounts. The first admin is not created automatically; include at least one user with `"role":"admin"`.

### 3. Render environment variables
Create a Web Service from this project and set:
- `NODE_ENV` = `production`
- `JWT_SECRET` = a long random secret (at least 32 random characters)
- `BLYNK_AUTH_TOKEN` = your device's Blynk Auth Token
- `BLYNK_LOCK_PIN` = `V0` (or your lock pin)
- `BLYNK_RFID_PIN` = `V1` (or your RFID status pin)
- `USERS_JSON` = your account JSON

Optional:
- `BLYNK_BASE_URL` = `https://blynk.cloud`
- `BLYNK_DEVICE_PIN` = another pin for an optional device-status value

Build command: `npm install`
Start command: `npm start`

## Test locally
```bash
npm install
# Set environment variables before running
npm start
```
Open `http://localhost:3000`.

## Security notes
- Never put your Blynk Auth Token in `public/app.js` or any browser code.
- Use HTTPS (Render provides it).
- Use unique passwords and keep `JWT_SECRET` private.
- This starter uses a signed, HTTP-only cookie. For a larger production deployment, add persistent session revocation, audit logs, CSRF protection, and a managed user database.
- Browser voice uses the device's built-in speech synthesis; the browser/device must support it.
- RFID status only displays what your ESP32 publishes to the configured Blynk pin. It cannot independently read the RC522.
