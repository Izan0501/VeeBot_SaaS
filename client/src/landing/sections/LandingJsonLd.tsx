// Datos estructurados de la landing (schema.org), en el idioma activo: la aplicación con sus dos planes y las preguntas
// frecuentes. Todo sale de los mismos textos que ve el visitante (`landing.pricing`, `landing.faq`): lo que dice el
// JSON-LD es lo que dice la página. La moneda es dólar (el `$` de la tarjeta). No lleva URL, logo ni cuentas de redes
// porque la landing no los tiene.

import { useTranslation } from 'react-i18next';

/** `$29` → `29`: el precio del JSON-LD sale del mismo texto que ve el visitante. */
const amount = (price: string): string => price.replace(/[^\d.]/g, '') || '0';

export default function LandingJsonLd() {
  const { t } = useTranslation();
  const faq = t('landing.faq.items', { returnObjects: true }) as { q: string; a: string }[];
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: 'VeeBot',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: t('landing.footer.about'),
        offers: [
          { '@type': 'Offer', name: t('landing.pricing.starter.name'), price: amount(t('landing.pricing.starter.price')), priceCurrency: 'USD' },
          {
            '@type': 'Offer',
            name: t('landing.pricing.agency.name'),
            price: amount(t('landing.pricing.agency.price')),
            priceCurrency: 'USD',
            priceSpecification: { '@type': 'UnitPriceSpecification', price: amount(t('landing.pricing.agency.price')), priceCurrency: 'USD', unitText: 'MONTH' },
          },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  };
  // `<` escapado: un texto con `</script>` no puede cerrar la etiqueta.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
