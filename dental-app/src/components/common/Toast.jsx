import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  X,
  ShieldCheck,
  Trash2,
  Unlock,
  Check
} from 'lucide-react';

export default function Toast() {
  const { toast, dismissToast, dialogState, closeDialog } = useApp();
  const [promptInput, setPromptInput] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (dialogState?.mode === 'prompt') {
      setPromptInput(dialogState.defaultValue || '');
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 40);
    }
  }, [dialogState]);

  // Keyboard Escape support for popups
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (dialogState) {
          closeDialog(dialogState.mode === 'prompt' ? null : false);
        } else if (toast && dismissToast) {
          dismissToast();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialogState, toast, closeDialog, dismissToast]);

  const renderToastAlert = () => {
    if (!toast) return null;

    const meta = (() => {
      switch (toast.type) {
        case 'success':
          return {
            title: 'Action Confirmed',
            icon: CheckCircle2,
            iconBg: 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400',
            accentBar: 'bg-emerald-500',
            btnCls: 'bg-emerald-600 hover:bg-emerald-700 text-white',
            isModalAlert: false
          };
        case 'warning':
          return {
            title: 'Clinical Notice',
            icon: AlertTriangle,
            iconBg: 'bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400',
            accentBar: 'bg-amber-500',
            btnCls: 'bg-amber-600 hover:bg-amber-700 text-white',
            isModalAlert: true
          };
        case 'error':
          return {
            title: 'Action Blocked / Alert',
            icon: AlertCircle,
            iconBg: 'bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400',
            accentBar: 'bg-rose-600',
            btnCls: 'bg-rose-600 hover:bg-rose-700 text-white',
            isModalAlert: true
          };
        default:
          return {
            title: 'System Notification',
            icon: Info,
            iconBg: 'bg-sky-100 dark:bg-sky-950/80 text-[#1C8DCD] dark:text-sky-400',
            accentBar: 'bg-[#1C8DCD]',
            btnCls: 'bg-[#1C8DCD] hover:bg-sky-700 text-white',
            isModalAlert: false
          };
      }
    })();

    const IconComp = meta.icon;

    // For Warnings & Errors: Neat, Centered Clinical Popup Alert Card
    if (meta.isModalAlert) {
      return (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4"
          onClick={() => dismissToast && dismissToast()}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
          >
            <div className={`h-1.5 w-full ${meta.accentBar}`} />
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${meta.iconBg}`}>
                    <IconComp className="w-6 h-6" />
                  </div>
                  <div className="space-y-1 pt-0.5">
                    <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                      {meta.title}
                    </h4>
                    <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                      {toast.message}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast && dismissToast()}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => dismissToast && dismissToast()}
                  className={`px-5 py-2 rounded-xl text-xs font-extrabold shadow-sm transition cursor-pointer ${meta.btnCls}`}
                >
                  OK, Understood
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // For Success & Info: Sleek Top-Center Clean Popup Card (non-blocking, with instant dismiss)
    return (
      <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[120] w-full max-w-md px-4 pointer-events-none">
        <div className="pointer-events-auto bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className={`h-1 w-full ${meta.accentBar}`} />
          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.iconBg}`}>
                <IconComp className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block leading-none mb-1">
                  {meta.title}
                </span>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                  {toast.message}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => dismissToast && dismissToast()}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-extrabold shrink-0 cursor-pointer transition"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderInteractiveDialog = () => {
    if (!dialogState) return null;

    const isDanger = dialogState.variant === 'danger';
    const isWarning = dialogState.variant === 'warning';
    const isPrompt = dialogState.mode === 'prompt';

    const headerAccent = isDanger
      ? 'bg-rose-600'
      : isWarning
        ? 'bg-amber-500'
        : 'bg-[#1C8DCD]';

    const iconWrapCls = isDanger
      ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400'
      : isWarning
        ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400'
        : 'bg-sky-100 dark:bg-sky-950/80 text-[#1C8DCD] dark:text-sky-400';

    const confirmBtnCls = isDanger
      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20'
      : isWarning
        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20'
        : 'bg-[#1C8DCD] hover:bg-sky-700 text-white shadow-sky-600/20';

    const HeaderIcon = isDanger ? Trash2 : isPrompt ? Unlock : ShieldCheck;

    const handleFormSubmit = (e) => {
      e.preventDefault();
      if (isPrompt) {
        if (!promptInput.trim()) return;
        closeDialog(promptInput.trim());
      } else {
        closeDialog(true);
      }
    };

    return (
      <div
        className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        onClick={() => closeDialog(isPrompt ? null : false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
        >
          <div className={`h-1.5 w-full ${headerAccent}`} />
          <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${iconWrapCls}`}>
                  <HeaderIcon className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    {dialogState.title || (isPrompt ? 'Admin Authorization Required' : 'Confirm Clinical Action')}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {dialogState.message}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => closeDialog(isPrompt ? null : false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isPrompt && (
              <div className="space-y-1.5 pt-1">
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {dialogState.inputLabel || 'Authorization / Audit Reason *'}
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  required
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder={dialogState.placeholder || 'Enter reason for audit & transaction log...'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:border-[#1C8DCD] focus:ring-2 focus:ring-[#1C8DCD]/20 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white outline-none transition"
                />
                <span className="text-[10px] text-slate-400 block">
                  Recorded automatically with Date, Time & User in the Audit Trail.
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => closeDialog(isPrompt ? null : false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                {dialogState.cancelText || 'Cancel'}
              </button>
              <button
                type="submit"
                className={`px-5 py-2 rounded-xl text-xs font-extrabold shadow-md flex items-center gap-1.5 transition cursor-pointer ${confirmBtnCls}`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{dialogState.confirmText || 'Confirm'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  return (
    <>
      {renderToastAlert()}
      {renderInteractiveDialog()}
    </>
  );
}
