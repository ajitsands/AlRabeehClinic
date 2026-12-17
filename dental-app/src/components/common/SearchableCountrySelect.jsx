import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Globe, Search, ChevronDown, X, Check } from 'lucide-react';

// Priority Countries (N/A first, then Bahrain & GCC, then frequent expatriate nations, then full A-Z world list)
const PRIORITY_COUNTRIES = [
  'N/A',
  'Bahrain',
  'Saudi Arabia',
  'United Arab Emirates',
  'Kuwait',
  'Oman',
  'Qatar',
  'India',
  'Philippines',
  'Pakistan',
  'Bangladesh',
  'Egypt',
  'Jordan',
  'Lebanon',
  'Syria',
  'Yemen',
  'Sri Lanka',
  'Nepal',
  'United Kingdom',
  'United States'
];

const ALL_OTHER_COUNTRIES = [
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda', 'Argentina',
  'Armenia', 'Australia', 'Austria', 'Azerbaijan', 'Bahamas', 'Barbados', 'Belarus', 'Belgium',
  'Belize', 'Benin', 'Bhutan', 'Bolivia', 'Bosnia and Herzegovina', 'Botswana', 'Brazil',
  'Brunei', 'Bulgaria', 'Burkina Faso', 'Burundi', 'Cabo Verde', 'Cambodia', 'Cameroon',
  'Canada', 'Central African Republic', 'Chad', 'Chile', 'China', 'Colombia', 'Comoros',
  'Congo', 'Costa Rica', 'Croatia', 'Cuba', 'Cyprus', 'Czech Republic', 'Denmark', 'Djibouti',
  'Dominica', 'Dominican Republic', 'Ecuador', 'El Salvador', 'Equatorial Guinea', 'Eritrea',
  'Estonia', 'Eswatini', 'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon', 'Gambia', 'Georgia',
  'Germany', 'Ghana', 'Greece', 'Grenada', 'Guatemala', 'Guinea', 'Guinea-Bissau', 'Guyana',
  'Haiti', 'Honduras', 'Hungary', 'Iceland', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Italy',
  'Jamaica', 'Japan', 'Kazakhstan', 'Kenya', 'Kiribati', 'Kosovo', 'Kyrgyzstan', 'Laos',
  'Latvia', 'Lesotho', 'Liberia', 'Libya', 'Liechtenstein', 'Lithuania', 'Luxembourg',
  'Madagascar', 'Malawi', 'Malaysia', 'Maldives', 'Mali', 'Malta', 'Marshall Islands',
  'Mauritania', 'Mauritius', 'Mexico', 'Micronesia', 'Moldova', 'Monaco', 'Mongolia',
  'Montenegro', 'Morocco', 'Mozambique', 'Myanmar', 'Namibia', 'Nauru', 'Netherlands',
  'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'North Korea', 'North Macedonia', 'Norway',
  'Palau', 'Palestine', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Poland', 'Portugal',
  'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis', 'Saint Lucia',
  'Saint Vincent and the Grenadines', 'Samoa', 'San Marino', 'Sao Tome and Principe',
  'Senegal', 'Serbia', 'Seychelles', 'Sierra Leone', 'Singapore', 'Slovakia', 'Slovenia',
  'Solomon Islands', 'Somalia', 'South Africa', 'South Korea', 'South Sudan', 'Spain', 'Sudan',
  'Suriname', 'Sweden', 'Switzerland', 'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand',
  'Timor-Leste', 'Togo', 'Tonga', 'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan',
  'Tuvalu', 'Uganda', 'Ukraine', 'Uruguay', 'Uzbekistan', 'Vanuatu', 'Vatican City',
  'Venezuela', 'Vietnam', 'Zambia', 'Zimbabwe'
];

export const COUNTRY_OPTIONS = [...PRIORITY_COUNTRIES, ...ALL_OTHER_COUNTRIES];

const PRIORITY_NATIONALITIES = [
  'N/A',
  'Bahraini',
  'Saudi',
  'Emirati',
  'Kuwaiti',
  'Omani',
  'Qatari',
  'Indian',
  'Filipino',
  'Pakistani',
  'Bangladeshi',
  'Egyptian',
  'Jordanian',
  'Lebanese',
  'Syrian',
  'Yemeni',
  'Sri Lankan',
  'Nepali',
  'British',
  'American'
];

const OTHER_NATIONALITIES = [
  'Afghan', 'Albanian', 'Algerian', 'Argentine', 'Armenian', 'Australian', 'Austrian',
  'Azerbaijani', 'Belarusian', 'Belgian', 'Bhutanese', 'Bolivian', 'Bosnian', 'Brazilian',
  'Bruneian', 'Bulgarian', 'Cambodian', 'Cameroonian', 'Canadian', 'Chilean', 'Chinese',
  'Colombian', 'Croatian', 'Cuban', 'Cypriot', 'Czech', 'Danish', 'Dutch', 'Ecuadorian',
  'Eritrean', 'Estonian', 'Ethiopian', 'Finnish', 'French', 'Georgian', 'German', 'Ghanaian',
  'Greek', 'Hungarian', 'Icelandic', 'Indonesian', 'Iranian', 'Iraqi', 'Irish', 'Italian',
  'Jamaican', 'Japanese', 'Kazakh', 'Kenyan', 'Korean', 'Kyrgyz', 'Latvian', 'Libyan',
  'Lithuanian', 'Malaysian', 'Maldivian', 'Maltese', 'Mauritanian', 'Mauritian', 'Mexican',
  'Moldovan', 'Moroccan', 'Myanmar', 'New Zealander', 'Nigerian', 'Norwegian', 'Palestinian',
  'Peruvian', 'Polish', 'Portuguese', 'Romanian', 'Russian', 'Rwandan', 'Scottish', 'Senegalese',
  'Serbian', 'Singaporean', 'Slovak', 'Slovenian', 'Somali', 'South African', 'Spanish',
  'Sudanese', 'Swedish', 'Swiss', 'Taiwanese', 'Tanzanian', 'Thai', 'Tunisian', 'Turkish',
  'Ugandan', 'Ukrainian', 'Uruguayan', 'Uzbek', 'Venezuelan', 'Vietnamese', 'Zambian', 'Zimbabwean'
];

export const NATIONALITY_OPTIONS = [...PRIORITY_NATIONALITIES, ...OTHER_NATIONALITIES];

const COUNTRY_TO_NATIONALITY = {
  bahrain: 'Bahraini',
  bah: 'Bahraini',
  'saudi arabia': 'Saudi',
  ksa: 'Saudi',
  'united arab emirates': 'Emirati',
  uae: 'Emirati',
  kuwait: 'Kuwaiti',
  oman: 'Omani',
  qatar: 'Qatari',
  india: 'Indian',
  ind: 'Indian',
  philippines: 'Filipino',
  pakistan: 'Pakistani',
  bangladesh: 'Bangladeshi',
  egypt: 'Egyptian',
  jordan: 'Jordanian',
  lebanon: 'Lebanese',
  syria: 'Syrian',
  yemen: 'Yemeni',
  'sri lanka': 'Sri Lankan',
  nepal: 'Nepali',
  'united kingdom': 'British',
  uk: 'British',
  'united states': 'American',
  usa: 'American',
  canada: 'Canadian',
  australia: 'Australian',
  sudan: 'Sudanese',
  morocco: 'Moroccan',
  tunisia: 'Tunisian',
  iraq: 'Iraqi',
  palestine: 'Palestinian',
  ethiopia: 'Ethiopian',
  kenya: 'Kenyan',
  nigeria: 'Nigerian',
  indonesia: 'Indonesian',
  malaysia: 'Malaysian',
  thailand: 'Thai',
  china: 'Chinese',
  turkey: 'Turkish',
  france: 'French',
  germany: 'German',
  italy: 'Italian',
  spain: 'Spanish'
};

export function resolveNationalityValue(rawValue) {
  const cleaned = String(rawValue || '').trim();
  if (!cleaned || cleaned.toUpperCase() === 'NA' || cleaned.toUpperCase() === 'N/A') {
    return 'N/A';
  }
  const lower = cleaned.toLowerCase();
  if (COUNTRY_TO_NATIONALITY[lower]) return COUNTRY_TO_NATIONALITY[lower];

  const exact = NATIONALITY_OPTIONS.find((n) => n.toLowerCase() === lower);
  if (exact) return exact;

  const partial = NATIONALITY_OPTIONS.find(
    (n) => n !== 'N/A' && (lower.includes(n.toLowerCase()) || n.toLowerCase().includes(lower))
  );
  return partial || cleaned;
}

// Common nationality demonym -> Country name mapping (for Bahrain Smart CPR autofill)
const DEMONYM_TO_COUNTRY = {
  bahraini: 'Bahrain',
  bahrain: 'Bahrain',
  bah: 'Bahrain',
  saudi: 'Saudi Arabia',
  'saudi arabian': 'Saudi Arabia',
  emirati: 'United Arab Emirates',
  uae: 'United Arab Emirates',
  kuwaiti: 'Kuwait',
  omani: 'Oman',
  qatari: 'Qatar',
  indian: 'India',
  ind: 'India',
  filipino: 'Philippines',
  philippine: 'Philippines',
  pakistani: 'Pakistan',
  bangladeshi: 'Bangladesh',
  egyptian: 'Egypt',
  jordanian: 'Jordan',
  lebanese: 'Lebanon',
  syrian: 'Syria',
  yemeni: 'Yemen',
  'sri lankan': 'Sri Lanka',
  nepali: 'Nepal',
  nepalese: 'Nepal',
  british: 'United Kingdom',
  uk: 'United Kingdom',
  american: 'United States',
  usa: 'United States',
  canadian: 'Canada',
  australian: 'Australia',
  sudanese: 'Sudan',
  moroccan: 'Morocco',
  tunisian: 'Tunisia',
  iraqi: 'Iraq',
  palestinian: 'Palestine',
  ethiopian: 'Ethiopia',
  kenyan: 'Kenya',
  nigerian: 'Nigeria',
  indonesian: 'Indonesia',
  malaysian: 'Malaysia',
  thai: 'Thailand',
  chinese: 'China',
  turkish: 'Turkey',
  french: 'France',
  german: 'Germany',
  italian: 'Italy',
  spanish: 'Spain'
};

export function resolveCountryValue(rawValue) {
  const cleaned = String(rawValue || '').trim();
  if (!cleaned || cleaned.toUpperCase() === 'NA' || cleaned.toUpperCase() === 'N/A') {
    return 'N/A';
  }
  const lower = cleaned.toLowerCase();
  if (DEMONYM_TO_COUNTRY[lower]) return DEMONYM_TO_COUNTRY[lower];

  const exact = COUNTRY_OPTIONS.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;

  const partial = COUNTRY_OPTIONS.find(
    (c) => c !== 'N/A' && (lower.includes(c.toLowerCase()) || c.toLowerCase().includes(lower))
  );
  return partial || 'N/A';
}

export default function SearchableCountrySelect({
  value = 'N/A',
  onChange,
  placeholder = 'Select Country (or N/A)...',
  options = COUNTRY_OPTIONS,
  aliasMap = DEMONYM_TO_COUNTRY,
  searchPlaceholder = 'Search country (e.g. Bahrain, India, N/A)...'
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const normalizedValue = value && String(value).trim() ? value : 'N/A';

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const filteredCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const mapped = aliasMap[q]?.toLowerCase();
    return options.filter((c) => {
      const cl = c.toLowerCase();
      return cl.includes(q) || (mapped && cl === mapped);
    });
  }, [query, options, aliasMap]);

  const handleSelect = (country) => {
    onChange(country || 'N/A');
    setIsOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border transition flex items-center justify-between gap-2 text-left cursor-pointer ${
          isOpen
            ? 'border-[#1C8DCD] ring-2 ring-[#1C8DCD]/25'
            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          <Globe className="w-3.5 h-3.5 text-[#1C8DCD] shrink-0" />
          <span
            className={`truncate font-bold ${
              normalizedValue === 'N/A'
                ? 'text-slate-500 dark:text-slate-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {normalizedValue || placeholder}
          </span>
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {normalizedValue !== 'N/A' && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange('N/A');
              }}
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700"
              title="Reset to N/A"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden">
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
                    if (filteredCountries.length > 0) {
                      handleSelect(filteredCountries[0]);
                    }
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1C8DCD]"
              />
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800/50">
            {filteredCountries.length === 0 ? (
              <button
                type="button"
                onClick={() => handleSelect('N/A')}
                className="w-full px-3 py-2.5 text-left text-xs text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
              >
                <span>No match found — set as <strong>N/A</strong></span>
              </button>
            ) : (
              filteredCountries.map((country) => {
                const isSelected = normalizedValue === country;
                return (
                  <button
                    key={country}
                    type="button"
                    onClick={() => handleSelect(country)}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0a2540] dark:text-sky-300 font-extrabold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                    }`}
                  >
                    <span>
                      {country === 'N/A' ? 'N/A (Not Specified)' : country}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#1C8DCD]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function SearchableNationalitySelect({ value = 'N/A', onChange }) {
  return (
    <SearchableCountrySelect
      value={value}
      onChange={onChange}
      placeholder="Select Nationality (or N/A)..."
      options={NATIONALITY_OPTIONS}
      aliasMap={COUNTRY_TO_NATIONALITY}
      searchPlaceholder="Search nationality (e.g. Bahraini, Indian, N/A)..."
    />
  );
}
