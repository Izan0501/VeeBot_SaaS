import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import esTranslation from './locales/es.json';

// Español (idioma por defecto) va en el bundle. Los demás idiomas se cargan cuando hacen falta, en un chunk
// aparte: así el JS inicial no lleva textos que el visitante no va a ver. `changeLanguage` espera la carga antes
// de cambiar, así que la página no parpadea al cambiar de idioma.
const lazyLocales = {
  type: 'backend',
  read(language, _namespace, callback) {
    const load = { en: () => import('./locales/en.json') }[language];
    if (!load) return callback(null, {});
    load()
      .then((module) => callback(null, module.default))
      .catch((error) => callback(error, null));
  },
};

i18n
  .use(lazyLocales)
  .use(initReactI18next)
  .init({
    resources: {
      es: {
        translation: esTranslation
      }
    },
    // Los idiomas incluidos se usan tal cual; el backend solo carga los que faltan.
    partialBundledLanguages: true,
    lng: localStorage.getItem('app_language') || 'es', // Idioma por defecto o guardado
    fallbackLng: 'es', // Español tiene todas las claves
    interpolation: {
      escapeValue: false // React ya hace un escape por defecto de XSS
    }
  });

// El atributo lang del documento sigue al idioma activo (lectores de pantalla, separación silábica, buscadores).
document.documentElement.lang = i18n.language;
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});

export default i18n;
