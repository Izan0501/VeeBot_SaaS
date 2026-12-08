import React from 'react';
import Hero             from '../landing/sections/Hero';
import DataSection      from '../landing/sections/DataSection';
import DigitalTwinSection from '../components/landing/DigitalTwinSection';
import ComparatorSection  from '../components/landing/ComparatorSection';
import MetricsSection   from '../landing/sections/MetricsSection';
import Deferred         from '../landing/sections/Deferred';
import Pricing            from '../components/landing/Pricing';
import FaqSection         from '../components/landing/FAQ';
import ScrollToTopBtn     from '../components/landing/ScrollToTopBtn';

const LandingPage = () => {
  return (
    <>
      {/* 1. Hero */}
      <Hero />

      {/* 2. Data Intelligence */}
      <DataSection />

      {/* 3. Analytics Preview */}
      <MetricsSection />

      {/* 4. Comparator — Versus AI */}
      <Deferred><ComparatorSection /></Deferred>

      {/* 5. Digital Twin */}
      <Deferred><DigitalTwinSection /></Deferred>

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