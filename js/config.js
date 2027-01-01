// કેન્દ્રીય સેટિંગ્સ. પાથ બદલવા હોય તો ફક્ત અહીં બદલવા.
export const CONFIG = {
  appName: 'સત્સંગ પુસ્તકાલય',
  booksBase: 'books/',
  booksIndex: 'books/books.json',
  // દરેક XML માટે: કેટલી વાર પ્રયત્ન કરવો, અને પ્રયત્નો વચ્ચે રાહ (બમણી થતી જાય છે)
  retry: { attempts: 3, baseDelayMs: 800, timeoutMs: 90000 },
  storage: { dbName: 'satsang-library', storeName: 'kv', version: 1 },
  font: { min: 16, max: 42, step: 2, mobileDefault: 20, desktopDefault: 20 },
  // Public Web OAuth Client ID (not a secret). See GOOGLE_DRIVE_SETUP.md.
  googleClientId: '282407729274-fefbfp2nr0tvom0aveu9ujou9680cuev.apps.googleusercontent.com',
  toastMs: 4500,
};
