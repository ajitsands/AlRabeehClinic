import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, X, Check, Plus, Tag } from 'lucide-react';
import { parseTagsString } from '../../utils/clinicalMastersUtils';

export default function SearchableMultiTagSelect({
  value = '', // Comma-separated string OR string[]
  onChange, // Called with comma-separated string
  options = [], // Master tag list
  placeholder = 'Search & select multiple tags...',
  emptyText = 'No matching tags in master.',
  accent = 'amber', // 'amber' | 'rose' | 'indigo'
  onAddNewMasterTag = null // Optional callback(newTag) to persist new tag into Master
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const selectedTags = useMemo(() => parseTagsString(value), [value]);
  const selectedLowerSet = useMemo(
    () => new Set(selectedTags.map((t) => t.toLowerCase())),
    [selectedTags]
  );

  // Merge master options + any legacy selected tags so existing values stay visible
  const mergedOptions = useMemo(() => {
    const map = new Map();
    [...options, ...selectedTags].forEach((opt) => {
      const clean = String(opt || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    });
    return Array.from(map.values());
  }, [options, selectedTags]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mergedOptions;
    return mergedOptions.filter((opt) => opt.toLowerCase().includes(q));
  }, [mergedOptions, query]);

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return mergedOptions.some((opt) => opt.toLowerCase() === q);
  }, [mergedOptions, query]);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const emitTags = (nextArr) => {
    onChange(nextArr.join(', '));
  };

  const toggleTag = (tag) => {
    const key = tag.toLowerCase();
    if (selectedLowerSet.has(key)) {
      emitTags(selectedTags.filter((t) => t.toLowerCase() !== key));
    } else {
      emitTags([...selectedTags, tag]);
    }
  };

  const removeTag = (tag, e) => {
    if (e) e.stopPropagation();
    const key = tag.toLowerCase();
    emitTags(selectedTags.filter((t) => t.toLowerCase() !== key));
  };

  const handleCreateAndSelect = async () => {
    const cleanNew = query.trim();
    if (!cleanNew) return;
    if (onAddNewMasterTag) {
      await onAddNewMasterTag(cleanNew);
    }
    if (!selectedLowerSet.has(cleanNew.toLowerCase())) {
      emitTags([...selectedTags, cleanNew]);
    }
    setQuery('');
  };

  const chipStyle =
    accent === 'rose'
      ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-800'
      : accent === 'indigo'
      ? 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-800'
      : 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800';

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Select2 Multi-Tag Box */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border transition flex items-center justify-between gap-2 cursor-pointer ${
          isOpen
            ? 'border-[#1C8DCD] ring-2 ring-[#1C8DCD]/25'
            : 'border-amber-200 dark:border-amber-900 hover:border-amber-400'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
          {selectedTags.length === 0 ? (
            <span className="text-xs text-slate-400 flex items-center gap-1.5 px-1">
              <Tag className="w-3 h-3 shrink-0" />
              <span className="truncate">{placeholder}</span>
            </span>
          ) : (
            selectedTags.map((tag) => (
              <span
                key={tag}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${chipStyle}`}
              >
                <span>{tag}</span>
                <span
                  role="button"
                  tabIndex={-1}
                  onClick={(e) => removeTag(tag, e)}
                  className="hover:opacity-70 cursor-pointer"
                  title={`Remove ${tag}`}
                >
                  <X className="w-3 h-3" />
                </span>
              </span>
            ))
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {selectedTags.length > 0 && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                emitTags([]);
              }}
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700"
              title="Clear all tags"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </div>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsOpen(false);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filteredOptions.length === 1) {
                      toggleTag(filteredOptions[0]);
                      setQuery('');
                    } else if (!exactMatchExists && query.trim()) {
                      handleCreateAndSelect();
                    }
                  }
                }}
                placeholder="Search master tags or type to add..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1C8DCD]"
              />
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800/50">
            {filteredOptions.map((opt) => {
              const isChecked = selectedLowerSet.has(opt.toLowerCase());
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleTag(opt)}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition cursor-pointer ${
                    isChecked
                      ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0a2540] dark:text-sky-300 font-extrabold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                  }`}
                >
                  <span>{opt}</span>
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border ${
                      isChecked
                        ? 'bg-[#1C8DCD] border-[#1C8DCD] text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {isChecked && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}

            {filteredOptions.length === 0 && !query.trim() && (
              <div className="px-3 py-3 text-xs text-slate-400 text-center">{emptyText}</div>
            )}

            {query.trim() && !exactMatchExists && (
              <button
                type="button"
                onClick={handleCreateAndSelect}
                className="w-full px-3 py-2.5 text-left text-xs font-extrabold text-[#1C8DCD] bg-sky-50/70 dark:bg-sky-950/40 hover:bg-sky-100 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Add &amp; Select &ldquo;{query.trim()}&rdquo;
                  {onAddNewMasterTag ? ' (Saves to Master)' : ''}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
