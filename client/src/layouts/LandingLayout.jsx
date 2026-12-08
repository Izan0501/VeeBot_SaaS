import React, { lazy, Suspense } from 'react';
import LandingNav from '../landing/sections/LandingNav';
import FloatingActions from '../landing/sections/FloatingActions';
// El motor (driver, tier, 3D) arranca después de la carga: va en un chunk aparte del JS inicial.
const LandingRuntime = lazy(() => import('../landing/LandingRuntime'));

const LandingLayout = ({ children }) => {
  return (
    <div className="flex flex-col min-h-screen font-sans bg-white dark:bg-slate-950 text-indigo-900 dark:text-white transition-colors duration-500 selection:bg-indigo-100 selection:text-indigo-900">
      <LandingNav />
      {/*
        Contexto de apilado propio (relative + z-0 + isolate): los canvas fijos del motor (el campo de partículas y el 3D)
        viven acá adentro, por encima del fondo de las secciones y por debajo de sus pantallas DOM (ver Landing_Motor3D).
        El pie de página es la última sección y también vive acá: comparte el contexto con el campo.
      */}
      <main className="flex-grow relative z-0 isolate">
        <Suspense fallback={null}>
          <LandingRuntime />
        </Suspense>
        {children}
      </main>
      {/* Botones flotantes (volver arriba y tema) — solo la zona pública */}
      <FloatingActions />
    </div>
  );
};

export default LandingLayout;
