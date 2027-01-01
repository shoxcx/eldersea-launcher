import { useEffect, useRef, useState } from 'react';

const LaunchSplash = ({ onDone }) => {
  const [exiting, setExiting] = useState(false);
  const onDoneRef = useRef(onDone);
  const finishedRef = useRef(false);
  const skipTimerRef = useRef(null);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const finishSplash = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onDoneRef.current?.();
  };

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      finishSplash();
      return undefined;
    }

    const fadeTimer = setTimeout(() => setExiting(true), 1460);
    const doneTimer = setTimeout(() => finishSplash(), 1920);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
      if (skipTimerRef.current) clearTimeout(skipTimerRef.current);
    };
  }, []);

  return (
    <div
      className={`launch-splash-overlay ${exiting ? 'is-exiting' : ''}`}
      onClick={() => {
        if (exiting || finishedRef.current) return;
        setExiting(true);
        skipTimerRef.current = setTimeout(() => finishSplash(), 320);
      }}
      role="presentation"
    >
      <div className="launch-splash-ambient" />

      <div className="launch-splash-stage">
        <div className="launch-logo-wrap">
          <img src="logo.png" alt="ElderSea" className="launch-splash-logo" />
          <div className="launch-logo-shadow" aria-hidden="true" />
        </div>

        <div className="launch-splash-meta">
          <div className="launch-splash-brand">ElderSea</div>
          <div className="launch-splash-welcome">Bon retour</div>
          <div className="launch-progress-track">
            <div className="launch-progress-fill" />
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .launch-splash-overlay {
          position: fixed;
          inset: 0;
          z-index: 9500;
          background: #050608;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 1;
          transform: scale(1) translateY(0);
          filter: blur(0px);
          transition:
            opacity 0.46s cubic-bezier(0.22, 1, 0.36, 1),
            transform 0.46s cubic-bezier(0.34, 1.56, 0.64, 1),
            filter 0.46s ease;
          cursor: pointer;
          user-select: none;
        }

        .launch-splash-overlay.is-exiting {
          opacity: 0;
          transform: scale(1.06) translateY(-10px);
          filter: blur(10px);
          pointer-events: none;
        }

        .launch-splash-ambient {
          position: absolute;
          width: 680px;
          height: 680px;
          border-radius: 50%;
          background: radial-gradient(
            circle,
            rgba(255, 255, 255, 0.085) 0%,
            rgba(167, 139, 250, 0.05) 38%,
            transparent 70%
          );
          animation: splashHaloBreath 1.8s ease-in-out infinite alternate;
          pointer-events: none;
        }

        .launch-splash-stage {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
        }

        .launch-logo-wrap {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
        }

        .launch-splash-logo {
          width: min(390px, 58vw);
          height: min(390px, 46vh);
          object-fit: contain;
          transform-origin: center 78%;
          filter: drop-shadow(0 28px 56px rgba(0, 0, 0, 0.82));
          animation:
            splashLogoGoofy 0.92s cubic-bezier(0.22, 1, 0.36, 1) forwards,
            splashLogoFloat 2.1s ease-in-out 0.92s infinite;
        }

        .launch-logo-shadow {
          width: 224px;
          height: 20px;
          margin-top: -18px;
          border-radius: 50%;
          background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.14) 0%, transparent 72%);
          filter: blur(6px);
          animation: splashShadowSync 0.92s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }

        .launch-splash-meta {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          margin-top: 2px;
        }

        .launch-splash-brand {
          font-size: 30px;
          font-weight: 700;
          letter-spacing: -0.03em;
          color: #ffffff;
          line-height: 1.05;
          animation: splashBrandGoofy 0.68s cubic-bezier(0.34, 1.56, 0.64, 1) 0.18s backwards;
        }

        .launch-splash-welcome {
          font-size: 14.5px;
          font-weight: 500;
          letter-spacing: 0.03em;
          color: rgba(255, 255, 255, 0.62);
          animation: splashWelcomeGoofy 0.64s cubic-bezier(0.34, 1.56, 0.64, 1) 0.32s backwards;
        }

        .launch-progress-track {
          width: 176px;
          height: 3px;
          margin-top: 10px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.11);
          overflow: hidden;
          animation: splashTrackFade 0.4s ease 0.36s backwards;
        }

        .launch-progress-fill {
          height: 100%;
          width: 0%;
          border-radius: 999px;
          background: linear-gradient(90deg, rgba(255, 255, 255, 0.45) 0%, #ffffff 100%);
          box-shadow: 0 0 12px rgba(255, 255, 255, 0.55);
          animation: splashBarFill 1.35s cubic-bezier(0.22, 1, 0.36, 1) 0.06s forwards;
        }

        @keyframes splashLogoGoofy {
          0% {
            opacity: 0;
            transform: translateY(-52px) scale(0.54, 1.34) rotate(-11deg);
          }
          34% {
            opacity: 1;
            transform: translateY(10px) scale(1.16, 0.84) rotate(5.5deg);
          }
          56% {
            opacity: 1;
            transform: translateY(-11px) scale(0.92, 1.09) rotate(-3.5deg);
          }
          76% {
            opacity: 1;
            transform: translateY(3px) scale(1.04, 0.96) rotate(1.6deg);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1, 1) rotate(0deg);
          }
        }

        @keyframes splashLogoFloat {
          0%, 100% {
            transform: translateY(0) rotate(0deg) scale(1, 1);
          }
          50% {
            transform: translateY(-7px) rotate(1.8deg) scale(1.015, 0.99);
          }
        }

        @keyframes splashShadowSync {
          0% {
            opacity: 0;
            transform: scaleX(0.42);
          }
          34% {
            opacity: 0.95;
            transform: scaleX(1.22);
          }
          56% {
            opacity: 0.55;
            transform: scaleX(0.84);
          }
          100% {
            opacity: 0.72;
            transform: scaleX(1);
          }
        }

        @keyframes splashBrandGoofy {
          0% {
            opacity: 0;
            transform: translateY(18px) scale(0.82, 1.18);
          }
          65% {
            opacity: 1;
            transform: translateY(-3px) scale(1.05, 0.95);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1, 1);
          }
        }

        @keyframes splashWelcomeGoofy {
          0% {
            opacity: 0;
            transform: translateY(12px) scale(0.92);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes splashTrackFade {
          from { opacity: 0; transform: scaleX(0.7); }
          to { opacity: 1; transform: scaleX(1); }
        }

        @keyframes splashBarFill {
          0% { width: 6%; }
          52% { width: 74%; }
          100% { width: 100%; }
        }

        @keyframes splashHaloBreath {
          from { opacity: 0.6; transform: scale(0.92); }
          to { opacity: 1; transform: scale(1.1); }
        }
      `}} />
    </div>
  );
};

export default LaunchSplash;
