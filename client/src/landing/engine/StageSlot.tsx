// Ranura de una etapa 3D: reserva su caja en el flujo y registra el elemento para que el motor dibuje su vista
// encima. Lo que va adentro (`children`) es la capa DOM proyectada: pantallas `.pl` con `data-pl`.
// Con `pinned`, la etapa queda fija (sticky) mientras se recorre un contenedor de `vh` alturas de pantalla.

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import './engine.css';
import { registerStage } from './stageSlots';

export interface StageSlotProps {
  id: string;
  fov: number;
  /**
   * Etapa fija durante `vh` pantallas; `poster` es el progreso que muestra con `?poster=1`. El contenedor fijo
   * (`.st-sticky`) puede llevar una clase propia (`className`, para su grilla), contenido a los lados de la etapa
   * (`before` y `after`) y un envoltorio de la etapa (`frameClass`). La etapa puede quedar desplazada dentro de él:
   * el motor mide el desplazamiento con el layout.
   */
  pinned?: { vh: number; poster: number; className?: string; frameClass?: string; before?: ReactNode; after?: ReactNode };
  /** Caja de la etapa (por defecto, todo el contenedor). */
  style?: CSSProperties;
  children?: ReactNode;
}

export default function StageSlot({ id, fov, pinned, style, children }: StageSlotProps) {
  const el = useRef<HTMLDivElement>(null);
  const dom = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  const poster = pinned?.poster;

  useEffect(() => {
    if (!el.current || !dom.current) return;
    return registerStage({ id, el: el.current, dom: dom.current, pin: pin.current ?? undefined, sticky: sticky.current ?? undefined, fov, posterProgress: poster });
  }, [id, fov, poster]);

  const stage = (
    <div className="st" ref={el} data-st={id} style={style ?? { height: '100%' }}>
      <div className="st-dom" ref={dom}>{children}</div>
    </div>
  );
  if (!pinned) return stage;
  return (
    <div ref={pin} data-pin={id} style={{ height: `calc(var(--vh) * ${pinned.vh}px)` }}>
      <div ref={sticky} className={pinned.className ? `st-sticky ${pinned.className}` : 'st-sticky'} style={{ overflow: 'hidden' }}>
        {pinned.before}
        {pinned.frameClass ? <div className={pinned.frameClass}>{stage}</div> : stage}
        {pinned.after}
      </div>
    </div>
  );
}
