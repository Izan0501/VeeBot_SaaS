import React from 'react';
import FieldZone          from '../landing/field/FieldZone';
import Hero               from '../landing/sections/Hero';
import DigitalTwinSection from '../landing/sections/DigitalTwinSection';
import MetricsSection     from '../landing/sections/MetricsSection';
import ComparatorSection  from '../landing/sections/ComparatorSection';
import DataSection        from '../landing/sections/DataSection';
import MissionSection     from '../landing/sections/MissionSection';
import PricingSection     from '../landing/sections/PricingSection';
import FaqSection         from '../landing/sections/FaqSection';
import SiteFooter         from '../landing/sections/SiteFooter';
import LandingJsonLd      from '../landing/sections/LandingJsonLd';
// Paleta del modo claro (una sala de color por sección). Va con la página, en el CSS inicial: sin ella hay un destello de blanco.
import '../landing/styles/palette.css';

/*
  Orden de la landing. Cada sección es una zona del campo de partículas: la forma que toma el fondo al recorrerla
  (ADR-18). El campo ordena las zonas por su posición medida, así que reordenar la página es mover estas líneas; el
  menú (`LandingNav`) y los enlaces del pie siguen el mismo orden. La misión no está en el menú.
*/
const LandingPage = () => {
  return (
    <>
      {/* 1. Hero */}
      <FieldZone state="chaos"><Hero /></FieldZone>

      {/* 2. Digital Twin: lo más novedoso va primero, justo después del hero */}
      <FieldZone state="head"><DigitalTwinSection /></FieldZone>

      {/* 3. Métricas (MacBook) y "Así puntúa" */}
      <FieldZone state="orbit"><MetricsSection /></FieldZone>

      {/* 4. Comparador — Versus AI */}
      <FieldZone state="versus"><ComparatorSection /></FieldZone>

      {/* 5. Data Intelligence: del caos del PDF al orden del Excel, justo antes de la misión */}
      <FieldZone state="table"><DataSection /></FieldZone>

      {/* Misión: el fondo dibuja la V de VeeBot */}
      <FieldZone state="mark"><MissionSection /></FieldZone>

      {/* 6. Pricing */}
      <FieldZone state="calm"><PricingSection /></FieldZone>

      {/* 7. FAQ */}
      <FieldZone state="calm"><FaqSection /></FieldZone>

      {/* Cierre: el robot de VeeBot hecho de partículas. El pie es corto, así que el paso a esta forma empieza antes. */}
      <FieldZone state="robot" ramp={[1.2, 0.75]}><SiteFooter /></FieldZone>

      <LandingJsonLd />
    </>
  );
};

export default LandingPage;
