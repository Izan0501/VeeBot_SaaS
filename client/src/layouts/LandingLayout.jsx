import React, { lazy, Suspense } from 'react';
import Footer from '../components/common/Footer';
import ThemeController from '../components/common/ThemeController';
import LandingNav from '../landing/sections/LandingNav';
import Deferred from '../landing/sections/Deferred';
// El motor (driver, tier, 3D) arranca después de la carga: va en un chunk aparte del JS inicial.
const LandingRuntime = lazy(() => import('../landing/LandingRuntime'));

const LandingLayout = ({ children }) => {
  return (
    <div className="flex flex-col min-h-screen font-sans bg-white dark:bg-slate-950 text-indigo-900 dark:text-white transition-colors duration-500 selection:bg-indigo-100 selection:text-indigo-900">
      <LandingNav />
      {/*
        Contexto de apilado propio (relative + z-0 + isolate): el canvas fijo del motor 3D vive acá adentro,
        por encima del fondo de las secciones y por debajo de sus pantallas DOM (ver Landing_Motor3D).
      */}
      <main className="flex-grow relative z-0 isolate">
        <Suspense fallback={null}>
          <LandingRuntime />
        </Suspense>
        {children}
      </main>
      <Deferred><Footer /></Deferred>
      {/* Floating theme switch — public zone only */}
      <ThemeController />
    </div>
  );
};

export default LandingLayout;
