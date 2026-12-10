import React from "react";
import type {ReactNode} from 'react';
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome';
import {faMinus, faWindowMaximize, faXmark} from '@fortawesome/free-solid-svg-icons';
import {isTauri} from '@tauri-apps/api/core';
import { platform } from '@tauri-apps/plugin-os';
import {getCurrentWindow} from '@tauri-apps/api/window';
import {useTranslation} from 'react-i18next';
import {TooltipText} from './TooltipText';

type MacControlIconName = 'close' | 'minimize' | 'maximize';

function MacControlIcon({name, className}: Readonly<{ name: MacControlIconName; className: string }>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 6 6" className={className} fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round">
      {name === 'close' && <path d="M1 1l4 4M5 1L1 5" />}
      {name === 'minimize' && <path d="M1 3h4" />}
      {name === 'maximize' && <path d="M2.25 2.25 1 1m0 0v1.5M1 1h1.5M3.75 2.25 5 1m0 0v1.5M5 1H3.5M2.25 3.75 1 5m0 0V3.5M1 5h1.5M3.75 3.75 5 5m0 0V3.5M5 5H3.5" />}
    </svg>
  );
}

function isMacOS() {
  if (isTauri()) {
    return platform() === 'macos';
  }
  return /macintosh|mac os x|macintel/i.test(navigator.userAgent);
}

export default function TitleBar({title, maximizable = true, actions}: Readonly<{title: string; maximizable?: boolean; actions?: ReactNode}>) {
  const {t} = useTranslation('common');
  const macOS = isMacOS();

  React.useEffect(() => {
    document.title = title;
    if (isTauri()) void getCurrentWindow().setTitle(title);
  }, [title]);

  const minimize = () => {
    if (isTauri()) void getCurrentWindow().minimize();
  };

  const toggleMaximize = () => {
    if (isTauri()) void getCurrentWindow().toggleMaximize();
  };

  const close = () => {
    if (isTauri()) void getCurrentWindow().close();
    else window.close();
  };

  const handleDragDoubleClick = () => {
    if (macOS) minimize();
    else toggleMaximize();
  };

  const macButtonClass = 'grid h-3.5 w-3.5 place-items-center rounded-full border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-400';
  const windowButtonClass = 'grid h-10 w-12 place-items-center text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400';

  const minimizeButton = (
    <button
      type="button"
      aria-label={t('windowMinimize')}
      title={t('windowMinimize')}
      onClick={minimize}
      className={macOS ? `${macButtonClass} border-[#e0a329] bg-[#febc2e]` : windowButtonClass}
    >
      {macOS ? (
        <MacControlIcon name="minimize" className="block h-[6px] w-[6px] text-[#020802] opacity-0 transition-opacity group-hover/traffic-lights:opacity-100 group-focus-within/traffic-lights:opacity-100" />
      ) : (
        <FontAwesomeIcon icon={faMinus} aria-hidden="true" className="block h-3 w-3" />
      )}
    </button>
  );

  const maximizeButton = maximizable && (
    <button
      type="button"
      aria-label={t('windowMaximize')}
      title={t('windowMaximize')}
      onClick={toggleMaximize}
      className={macOS ? `${macButtonClass} border-[#21a832] bg-[#28c840]` : windowButtonClass}
    >
      {macOS ? (
        <MacControlIcon name="maximize" className="block h-[6px] w-[6px] text-[#020802] opacity-0 transition-opacity group-hover/traffic-lights:opacity-100 group-focus-within/traffic-lights:opacity-100" />
      ) : (
        <FontAwesomeIcon icon={faWindowMaximize} aria-hidden="true" className="block h-3 w-3" />
      )}
    </button>
  );

  const closeButton = (
    <button
      type="button"
      aria-label={t('windowClose')}
      title={t('windowClose')}
      onClick={close}
      className={macOS ? `${macButtonClass} border-[#e0443e] bg-[#ff5f57]` : `${windowButtonClass} hover:bg-red-600 hover:text-white focus-visible:outline-red-400`}
    >
      {macOS ? (
        <MacControlIcon name="close" className="block h-[6px] w-[6px] text-[#020802] opacity-0 transition-opacity group-hover/traffic-lights:opacity-100 group-focus-within/traffic-lights:opacity-100" />
      ) : (
        <FontAwesomeIcon icon={faXmark} aria-hidden="true" className="block h-3 w-3" />
      )}
    </button>
  );

  return (
    <header className="relative flex h-10 shrink-0 items-center border-b border-zinc-800 bg-transparent text-xs text-zinc-300" data-controls-position={macOS ? 'left' : 'right'}>
      {macOS ? (
        <>
          <div className="group/traffic-lights z-10 flex shrink-0 items-center gap-2 px-3">
            {closeButton}
            {minimizeButton}
            {maximizeButton}
          </div>
          <div
            data-tauri-drag-region={true}
            onDoubleClick={maximizable ? handleDragDoubleClick : undefined}
            className="relative flex h-full min-w-0 flex-1 cursor-default select-none items-center justify-center"
          >
            <TooltipText data-tauri-drag-region={true} className="truncate">Biolaris Media — {title}</TooltipText>
          </div>
          <div className={`z-10 flex h-full shrink-0 items-center justify-end ${maximizable ? 'w-[82px]' : 'w-[60px]'}`}>
            {actions}
          </div>
        </>
      ) : (
        <>
          <div
            className="flex h-full min-w-0 flex-1 cursor-default select-none items-center px-4"
            onDoubleClick={maximizable ? handleDragDoubleClick : undefined}
            data-tauri-drag-region={true}
          >
            <TooltipText data-tauri-drag-region={true} className="truncate">Biolaris Media — {title}</TooltipText>
          </div>
          <div className="z-10 flex h-full shrink-0 items-center">
            {actions}
            {minimizeButton}
            {maximizeButton}
            {closeButton}
          </div>
        </>
      )}
    </header>
  );
}