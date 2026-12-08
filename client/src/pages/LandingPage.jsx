import React from 'react';
import FieldZone        from '../landing/field/FieldZone';
import Hero             from '../landing/sections/Hero';
import DataSection      from '../landing/sections/DataSection';
import DigitalTwinSection from '../landing/sections/DigitalTwinSection';
import ComparatorSection  from '../landing/sections/ComparatorSection';
import MetricsSection   from '../landing/sections/MetricsSection';
import Deferred         from '../landing/sections/Deferred';
import Pricing            from '../components/landing/Pricing';
import FaqSection         from '../components/landing/FAQ';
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

      {/* 6. Pricing */}
      <Deferred><Pricing /></Deferred>

      {/* 7. FAQ */}
      <Deferred><FaqSection /></Deferred>

      {/* 8. Scroll-to-top (Floating) */}
      <ScrollToTopBtn />
    </>
  );
};

export default LandingPage;