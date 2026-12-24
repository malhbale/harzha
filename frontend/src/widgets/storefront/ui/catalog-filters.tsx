import { useState } from "react";
import { propertyValue } from "@/shared/model/product";
import { Sheet } from "@/shared/ui/sheet";
import type { CatalogFacet, CatalogSelection } from "../model/filter";
import { ShopIcon } from "./shop-icon";
import s from "./catalog-filters.module.css";

interface Props {
  facets: CatalogFacet[];
  selection: CatalogSelection;
  onChange: (selection: CatalogSelection) => void;
}

function facetName(facet: CatalogFacet) {
  return facet.unit ? facet.name + " (" + facet.unit + ")" : facet.name;
}

function selectedValue(facet: CatalogFacet, selection: CatalogSelection) {
  return facet.values.find(value => value.key === selection[facet.key]);
}

function without(selection: CatalogSelection, key: string): CatalogSelection {
  const next = { ...selection };
  delete next[key];
  return next;
}

type ResultCounter = { countMatches: (selection: CatalogSelection) => number };

function FilterChoices({ facets, selection, onChange, countMatches }: Props & ResultCounter) {
  const [draft, setDraft] = useState(selection);
  const count = countMatches(draft);
  return <div className={s.choices}>
    {facets.map(facet => {
      const current = selectedValue(facet, draft);
      const options = <div className={s.values} role="group" aria-label={facetName(facet)}>
          {facet.values.map(value => {
            const active = current?.key === value.key;
            return <button className="option" key={value.key} aria-pressed={active}
              onClick={() => setDraft(previous => active ? without(previous, facet.key) : { ...previous, [facet.key]: value.key })}>
              {value.value}{active && <ShopIcon name="check" size={16} />}
            </button>;
          })}
        </div>;
      if (facet.values.length <= 6) return <section className={s.group} key={facet.key}>
        <h3>{facetName(facet)}</h3>
        {options}
      </section>;
      return <details className={s.group} key={facet.key}>
        <summary>
          <span>{facetName(facet)}{current && <small>{current.value}</small>}</span>
          <ShopIcon name="down" size={18} />
        </summary>
        {options}
      </details>;
    })}
    <div className={s.apply}>
      <div className={s.preview}>
        <span role="status">Найдено товаров: {count}</span>
        <button className={s.reset} onClick={() => setDraft({})}>Сбросить</button>
      </div>
      <button className="primary-button" onClick={() => onChange(draft)}>Применить фильтры</button>
    </div>
  </div>;
}

export function CatalogFilters({ facets, selection, onChange, countMatches }: Props & ResultCounter) {
  const [open, setOpen] = useState(false);
  const count = Object.keys(selection).length;
  return <>
    <button className={`secondary-button ${s.trigger}`} aria-haspopup="dialog" aria-expanded={open}
      data-active={count > 0} onClick={event => { event.currentTarget.focus(); setOpen(true); }}>
      <ShopIcon name="filter" />Фильтры{count > 0 && <span> · {count}</span>}
    </button>
    {open && <Sheet title="Фильтры каталога" onClose={() => setOpen(false)}>
      <FilterChoices facets={facets} selection={selection} countMatches={countMatches}
        onChange={next => { onChange(next); setOpen(false); }} />
    </Sheet>}
  </>;
}

export function AppliedCatalogFilters({ facets, selection, onChange, onEmpty }: Props & { onEmpty: () => void }) {
  if (!Object.keys(selection).length) return null;
  return <div className={s.applied} role="group" aria-label="Применённые фильтры">
    {facets.map(facet => {
      const current = selectedValue(facet, selection);
      if (!current) return null;
      const label = facet.name + " · " + propertyValue({ ...facet, value: current.value });
      return <button className="option" key={facet.key} aria-label={`Убрать фильтр «${label}»`}
        onClick={event => {
          const nearest = event.currentTarget.nextElementSibling ?? event.currentTarget.previousElementSibling;
          if (nearest instanceof HTMLElement) nearest.focus();
          else onEmpty();
          onChange(without(selection, facet.key));
        }}>
        <span>{label}</span><ShopIcon name="close" size={16} />
      </button>;
    })}
  </div>;
}
