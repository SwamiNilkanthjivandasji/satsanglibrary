# Google Drive હાઇલાઇટ્સ ચાલુ કરવાં

હાઇલાઇટ્સ, રંગો અને નોંધો સ્થાનિક IndexedDBમાં અત્યારે કામ કરે છે. Google OAuth Client ID મળ્યા વગર Google login અને live Drive sync ચાલુ થઈ શકતાં નથી. કોઈ backend કે client secretની જરૂર નથી.

## એક વખત કરવાનું સેટઅપ

1. [Google Cloud Console](https://console.cloud.google.com/)માં પ્રોજેક્ટ બનાવો અને **Google Drive API** enable કરો.
2. **Google Auth Platform → Branding**માં એપનું નામ, support email, homepage અને privacy policy આપો. આ રિપોઝિટરીનું `privacy.html` પાનું પ્રકાશિત થયા પછી તેનો URL વાપરી શકો છો. પ્રકાશિત કરતાં પહેલાં તેમાંની માહિતી તમારા ઉપયોગ સાથે મેળ ખાતી હોવાની ખાતરી કરો.
3. **Audience**માં External પસંદ કરો. Testing દરમિયાન તમારું Google email test user તરીકે ઉમેરો. સૌ માટે ખોલતાં પહેલાં production publishingની Googleની પ્રક્રિયા પૂરી કરો.
4. **Data Access**માં આ scopes ઉમેરો:
   - `openid`
   - `email`
   - `https://www.googleapis.com/auth/drive.appdata`
5. **Clients → Create client → Web application** પસંદ કરો. **Authorized JavaScript origins**માં ફક્ત origin ઉમેરો, URLનો path નહીં:
   - સ્થાનિક ચકાસણી માટે `http://localhost` અને `http://localhost:4173`
   - GitHub Pages પર આ જ રિપોઝિટરી હોસ્ટ કરો તો `https://swaminilkanthjivandasji.github.io`
   - custom domain હોય તો તેનો HTTPS origin પણ ઉમેરો.
6. મળેલો **Client ID** `js/config.js`માં `googleClientId: ''`ના સ્થાને મૂકો. Client ID જાહેર configuration છે. **Client secret ક્યારેય આ એપ કે Git repositoryમાં મૂકશો નહીં.**
7. એપ publish કરો. એપના “મારા હાઇલાઇટ્સ”માં **Google સાથે જોડાઓ** દબાવો અને જરૂરી પરવાનગી આપો. OAuthનું account chooser ફક્ત યુઝરના બટન દબાવવાથી ખૂલે છે.

## ડેટા ક્યાં જાય છે

- Google સાથે જોડાયા પહેલાં: આ browserના સ્થાનિક IndexedDBમાં.
- જોડાયા પછી: પસંદ કરેલા યુઝરના પોતાના Driveના **hidden `appDataFolder`**માં. સામાન્ય My Driveમાં ફાઇલો દેખાતી નથી; એપ આ ફોલ્ડર વાંચે છે.
- દરેક હાઇલાઇટની અલગ `highlight-<id>.json` ફાઇલ છે. તેમાં પુસ્તક/પ્રકરણનો સંદર્ભ, પસંદ કરેલું લખાણ, રંગ, નોંધ, anchors અને update timestamp રહે છે.
- `drive.appdata` scopeથી સામાન્ય Drive documentsનો access મળતો નથી. એપના પોતાના server પર નોંધો અપલોડ થતી નથી.
- પ્રથમ વખત guestમાંથી Google સાથે જોડાતાં તે ઉપકરણની guest નોંધો પસંદ કરેલા એકાઉન્ટમાં ઉમેરાય છે. એક Google accountની નોંધો બીજા accountમાં આપમેળે કૉપી થતી નથી.
- Access token ફક્ત memoryમાં છે. Reload અથવા token expire થયા પછી ફરી **Google સાથે જોડાઓ** જરૂરી થઈ શકે છે. આ દરમ્યાન સ્થાનિક edits સાચવાય છે; ફરી જોડાતાં sync થાય છે.
- કાઢેલી નોંધ માટે deletion record રહે છે જેથી બીજા ઉપકરણમાંથી જૂની નોંધ પાછી ન આવે. અલગ નોંધોની ફાઇલો અલગ હોવાને લીધે બીજા ઉપકરણની અસંબંધિત નોંધ overwrite થતી નથી. એક જ નોંધ એકસાથે બે ઉપકરણમાં બદલાય તો નવી timestampવાળો ફેરફાર પ્રાધાન્ય મેળવે છે; ઉપકરણોની ઘડિયાળ સાચી રાખો.
- Logout પછી તે accountની નોંધો આ UIમાંથી અલગ થાય છે. Driveની મૂળ નોંધો દૂર થતી નથી. સંપૂર્ણ app-data દૂર કરવા Google Drive → Settings → Manage appsનો ઉપયોગ કરો.
- JSON exportનો વિકલ્પ નથી. Browserનો સ્થાનિક ડેટા સાફ થાય તો એ જ Google account સાથે ફરી જોડાઈને અગાઉ સફળતાપૂર્વક sync થયેલી નોંધો પાછી મેળવી શકાય છે. Sync પહેલાંની માત્ર સ્થાનિક નોંધો પાછી મળવાની ખાતરી નથી.
- Persistent storage browserની આપમેળે થતી eviction સામે મદદ કરે છે; યુઝર પોતે site data કાઢે તે રોકી શકાતું નથી. પુસ્તકો ફરી online ખોલતાં download થાય છે.

## Live ચકાસણી

1. એક નોંધ guest તરીકે બનાવો, reload કરીને રહે છે તે જુઓ.
2. એકાઉન્ટ A સાથે જોડાઓ; Drive status સફળ થાય ત્યાં સુધી રાહ જુઓ.
3. બીજા browser/deviceમાં Aથી જોડાઈ તે નોંધ આવે તે જુઓ.
4. નોંધનો રંગ/લખાણ બદલો અને sync કરો. કાઢેલી નોંધ બીજા device પર sync પછી પાછી ન આવવી જોઈએ.
5. Logout કરીને account Bથી જોડાઓ; Aની નોંધો Bમાં ન આવવી જોઈએ.
6. Offline edit → online → ફરી જોડાઓ/syncનો ક્રમ ચકાસો. Popup બંધ કરવું, permission ન આપવી અને session expiry વખતે સ્થાનિક નોંધો રહેવી જોઈએ.

## સંદર્ભ

- [Google Identity Services token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)
- [OAuth Web client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)
- [Drive application data folder](https://developers.google.com/workspace/drive/api/guides/appdata)
- [Drive upload API](https://developers.google.com/workspace/drive/api/guides/manage-uploads)

## સ્થાનિક ચકાસણીઓ

`node --test tests/reader.test.mjs tests/drive.test.mjs`

`node scripts/preview.mjs` પછી `http://localhost:4173/tests/browser.html` પર DOM highlight renderingની ચકાસણીઓ દેખાશે.
