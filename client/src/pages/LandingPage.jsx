import React from 'react';
import FieldZone        from '../landing/field/FieldZone';
import Hero             from '../landing/sections/Hero';
import DataSection      from '../landing/sections/DataSection';
import DigitalTwinSection from '../landing/sections/DigitalTwinSection';
import ComparatorSection  from '../landing/sections/ComparatorSection';
import MetricsSection   from '../landing/sections/MetricsSection';
import MissionSection   from '../landing/sections/MissionSection';
import PricingSection   from '../landing/sections/PricingSection';
import FaqSection       from '../landing/sections/FaqSection';
import ScrollToTopBtn     from '../components/landing/ScrollToTopBtn';

const LandingPage = () => {
  return (
    <>
      {/* Cada sección migrada es una zona del campo de partículas: la forma que toma el fondo al recorrerla
          (ADR-18). El orden de la página se cambia moviendo estas líneas; el campo ordena las zonas solo. */}

      {/* 1. Hero */}
      <FieldZone state="chaos"><Hero /></FieldZone>

      {/* 2. Data Intelligence */}
      <FieldZone state="table"><DataSection /></FieldZone>

      {/* 3. Analytics Preview */}
      <FieldZone state="orbit"><MetricsSection /></FieldZone>

      {/* 4. Comparator — Versus AI */}
      <FieldZone state="versus"><ComparatorSection /></FieldZone>

      {/* 5. Digital Twin */}
      <FieldZone state="head"><DigitalTwinSection /></FieldZone>

      {/* Misión: el fondo dibuja la V de VeeBot (en el orden final va después de Data) */}
      <FieldZone state="mark"><MissionSection /></FieldZone>

      {/* 6. Pricing */}
      <FieldZone state="calm"><PricingSection /></FieldZone>

      {/* 7. FAQ */}
      <FieldZone state="calm"><FaqSection /></FieldZone>

      {/* 8. Scroll-to-top (Floating) */}
      <ScrollToTopBtn />
    </>
  );
};

export default LandingPage;