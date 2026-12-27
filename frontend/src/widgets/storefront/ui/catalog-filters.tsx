import { useId, useState } from "react";
import { propertyValue } from "@/shared/model/product";
import { Sheet } from "@/shared/ui/sheet";
import { defaultPreferences, type CatalogFacet, type CatalogOrder, type CatalogPreferences, type CatalogSelection } from "../model/filter";
import { ShopIcon } from "./shop-icon";
import s from "./catalog-filters.module.css";

interface FilterValues {
  facets: CatalogFacet[];
  selection: CatalogSelection;
  preferences: CatalogPreferences;
}

interface Props extends FilterValues {
  countMatches: (selection: CatalogSelection, preferences: CatalogPreferences) => number;
  onChange: (selection: CatalogSelection, preferences: CatalogPreferences) => void;
}

const orderLabels = {
  default: "По умолчанию",
  asc: "Сначала дешевле",
  desc: "Сначала дороже",
  title: "По названию",
} satisfies Record<CatalogOrder, string>;
const catalogOrders = Object.keys(orderLabels) as CatalogOrder[];
const stockLabel = "Только товары в наличии";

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

function FilterChoices({ facets, selection, preferences, onChange, countMatches }: Props) {
  const [draft, setDraft] = useState(selection);
  const [draftPreferences, setDraftPreferences] = useState(preferences);
  const orderName = useId();
  const count = countMatches(draft, draftPreferences);
  return <div className={s.choices}>
    <fieldset className={`${s.group} ${s.order}`}>
      <legend>Сортировка</legend>
      <div className={s.orderOptions}>
        {catalogOrders.map(order => <label className={s.preference} key={order}>
          <input type="radio" name={orderName} value={order} checked={draftPreferences.order === order}
            onChange={() => setDraftPreferences(previous => ({ ...previous, order }))} />
          <span>{orderLabels[order]}</span>
        </label>)}
      </div>
    </fieldset>
    <div className={s.group}>
      <label className={s.preference}>
        <input type="checkbox" checked={draftPreferences.availableOnly} onChange={event => {
          const availableOnly = event.currentTarget.checked;
          setDraftPreferences(previous => ({ ...previous, availableOnly }));
        }} />
        <span>{stockLabel}</span>
      </label>
    </div>
    {facets.map(facet => {
      const current = selectedValue(facet, draft);
      const options = <div className={s.values} role="group" aria-label={facetName(facet)}>
          {facet.values.map(value => {
            const active = current?.key === value.key;
            return <button type="button" className={`option ${s.value}`} key={value.key} aria-pressed={active}
              onClick={() => setDraft(previous => active ? without(previous, facet.key) : { ...previous, [facet.key]: value.key })}>
              <span>{value.value}</span>{active && <ShopIcon name="check" size={16} />}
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
        <button type="button" className={s.reset} onClick={() => { setDraft({}); setDraftPreferences(defaultPreferences); }}>
          Сбросить
        </button>
      </div>
      <button type="button" className="primary-button" onClick={() => onChange(draft, draftPreferences)}>Применить фильтры</button>
    </div>
  </div>;
}

interface TriggerProps extends Pick<FilterValues, "selection" | "preferences"> {
  open: boolean;
  onOpen: () => void;
}

export function CatalogFilterTrigger({ selection, preferences, open, onOpen }: TriggerProps) {
  const countId = useId();
  const count = Object.keys(selection).length + Number(preferences.order !== "default") + Number(preferences.availableOnly);
  return <button type="button" className={`secondary-button ${s.trigger}`} aria-label="Фильтры"
    aria-describedby={count ? countId : undefined} aria-haspopup="dialog" aria-expanded={open}
    data-active={count > 0} onClick={event => { event.currentTarget.focus(); onOpen(); }}>
    <ShopIcon name="filter" size={20} />
    <span className={s.triggerLabel}>Фильтры</span>
    {count > 0 && <span className={s.count} id={countId}><span className="sr-only">Применено параметров: </span>{count}</span>}
  </button>;
}

export function CatalogFilters({ onClose, onChange, ...choices }: Props & { onClose: () => void }) {
  return <Sheet title="Фильтры каталога" onClose={onClose}>
    <FilterChoices {...choices} onChange={(nextSelection, nextPreferences) => {
      onChange(nextSelection, nextPreferences);
      onClose();
    }} />
  </Sheet>;
}

interface AppliedProps extends FilterValues {
  onChange: (selection: CatalogSelection) => void;
  onPreferences: (preferences: CatalogPreferences) => void;
  onEmpty: () => void;
}

function AppliedFilter({ label, onRemove, onEmpty }: { label: string; onRemove: () => void; onEmpty: () => void }) {
  return <button type="button" className="option" aria-label={`Убрать фильтр «${label}»`}
    onClick={event => {
      const nearest = event.currentTarget.nextElementSibling ?? event.currentTarget.previousElementSibling;
      if (nearest instanceof HTMLElement) nearest.focus();
      else onEmpty();
      onRemove();
    }}>
    <span>{label}</span><ShopIcon name="close" size={16} />
  </button>;
}

export function AppliedCatalogFilters({ facets, selection, preferences, onChange, onPreferences, onEmpty }: AppliedProps) {
  const { order, availableOnly } = preferences;
  if (!Object.keys(selection).length && order === "default" && !availableOnly) return null;
  return <div className={s.applied} role="group" aria-label="Применённые фильтры">
    {order !== "default" && <AppliedFilter label={orderLabels[order]} onEmpty={onEmpty}
      onRemove={() => onPreferences({ ...preferences, order: "default" })} />}
    {availableOnly && <AppliedFilter label={stockLabel} onEmpty={onEmpty}
      onRemove={() => onPreferences({ ...preferences, availableOnly: false })} />}
    {facets.map(facet => {
      const current = selectedValue(facet, selection);
      if (!current) return null;
      const label = facet.name + " · " + propertyValue({ ...facet, value: current.value });
      return <AppliedFilter key={facet.key} label={label} onEmpty={onEmpty}
        onRemove={() => onChange(without(selection, facet.key))} />;
    })}
  </div>;
}
