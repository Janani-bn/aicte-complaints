import { useState } from 'react';

export default function Tabs({ tabs, defaultIndex = 0, onChange }) {
  const [active, setActive] = useState(defaultIndex);

  const handleChange = (index) => {
    setActive(index);
    onChange?.(index);
  };

  return (
    <div>
      <div className="border-b border-slate-200" role="tablist">
        <div className="flex gap-1 -mb-px">
          {tabs.map((tab, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={active === i}
              onClick={() => handleChange(i)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                active === i
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" className="pt-5 animate-fade-in" key={active}>
        {tabs[active]?.content}
      </div>
    </div>
  );
}
