import { useRef, type CSSProperties } from "react";
import type { Accent } from "@/shared/model/appearance";
import { Icon } from "@/shared/ui/icon";
import { colorPresets, hexColor } from "./catalog-style";
import { DesignSection } from "./design-section";
import styles from "./dashboard.module.css";

const palette = [
  ["#f7f6f2", "Молочный"], ["#ffffff", "Белый"], ["#e8dfd3", "Песочный"],
  ["#d9e3d4", "Шалфей"], ["#dce7f1", "Голубой"], ["#f2dedd", "Пудровый"],
  ["#e6dff0", "Сиреневый"], ["#191b18", "Графитовый"],
];

const accents = [
  { value: "coral", label: "Коралловый" },
  { value: "olive", label: "Оливковый" },
] as const;
type Colors = { background: string; accent: Accent };

export function DesignColors({ hex, background, accent, onChange }: Colors & {
  hex: string;
  onChange: (patch: Partial<Colors>) => void;
}) {
  const valid = hexColor.test(hex);
  const selectedPreset = colorPresets.find(preset => valid && background === preset.background && accent === preset.accent);
  const coralButton = useRef<HTMLButtonElement>(null);
  const summary = valid
    ? (selectedPreset?.title ?? hex) + " · " + (accent === "coral" ? "Коралловый" : "Оливковый")
    : "Проверьте код цвета";

  function changeColor(value: string) {
    onChange({ background: hexColor.test(value) ? value.toLowerCase() : value });
  }

  return <DesignSection id="background-title" title="Цвета витрины" icon="brush" issue={!valid} summary={summary}>
    <p className={styles.muted}>Выберите пару цветов или настройте фон и акцент отдельно.</p>
    <div className={styles.presets} role="group" aria-label="Готовые цвета витрины">
      {colorPresets.map(preset => <button key={preset.title} type="button" className={styles.preset}
        aria-pressed={preset === selectedPreset}
        onClick={() => onChange({ background: preset.background, accent: preset.accent })}>
        <span className={styles.presetSample} aria-hidden="true" style={{
          "--sample-background": preset.background, "--sample-accent": preset.sample,
        } as CSSProperties}><span /></span>
        <span className={styles.presetLabel}><strong>{preset.title}</strong><small>{preset.hint}</small></span>
        {preset === selectedPreset && <Icon name="check" size={16} />}
      </button>)}
    </div>
    <div className={styles.fineTuneBody}>
      <h3 className={styles.designLabel}>Фон страницы</h3>
      <div className={styles.palette} role="group" aria-label="Готовые цвета фона">
        {palette.map(([value, name]) => <button key={value} type="button" className={styles.swatch}
          style={{ backgroundColor: value }} title={name} aria-label={name} aria-pressed={valid && background === value}
          onClick={() => changeColor(value)}>
          {valid && background === value && <span><Icon name="check" size={16} /></span>}
        </button>)}
      </div>
      <div className={styles.colorFields}>
        <label className={styles.field}>Свой цвет
          <input className="control" type="color" aria-label="Выбрать цвет фона" value={background}
            onChange={event => changeColor(event.target.value)} />
        </label>
        <label className={styles.field}>Код цвета (HEX)
          <input className="control" type="text" aria-invalid={!valid} aria-describedby={!valid ? "background-error" : undefined}
            value={hex} maxLength={7} spellCheck={false} autoCapitalize="off"
            onChange={event => changeColor(event.target.value.replace(/^([^#])/, "#$1"))} />
        </label>
      </div>
      {!valid && <p className="feedback" role="alert" id="background-error">Введите шесть цифр или букв A–F после #, например #F7F6F2.</p>}
      <h3 className={styles.designLabel}>Акцент</h3>
      <div className={styles.actions} role="group" aria-label="Цвет акцента">
        {accents.map(({ value, label }) => <button type="button" className="option" key={value}
          ref={value === "coral" ? coralButton : undefined}
          aria-pressed={accent === value} onClick={() => onChange({ accent: value })}>
          <span className={styles.accentDot} data-sample={value} aria-hidden="true" />
          {label}{accent === value && <Icon name="check" size={16} />}
        </button>)}
      </div>
      {accent !== "coral" && <button type="button" className={styles.textButton} onClick={() => {
        onChange({ accent: "coral" });
        coralButton.current?.focus();
      }}>Сбросить акцент</button>}
    </div>
  </DesignSection>;
}
