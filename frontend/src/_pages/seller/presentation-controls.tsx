"use client";

import { useId, type ReactNode } from "react";
import * as RadioGroup from "@radix-ui/react-radio-group";
import type { StorePresentation } from "@/shared/model/appearance";
import { Icon } from "@/shared/ui/icon";
import styles from "./presentation.module.css";

type Choice<T extends string> = { value: T; label: string; sketch?: ReactNode };
type Props<T extends string> = {
  title: string;
  value: T;
  options: readonly Choice<T>[];
  onChange: (value: T) => void;
};

export function DesignChoice<T extends string>({ title, value, options, onChange }: Props<T>) {
  const id = useId();
  return <div className={styles.choice}>
    <h3 id={id}>{title}</h3>
    <RadioGroup.Root className={styles.options} value={value} aria-labelledby={id} onValueChange={next => {
      const match = options.find(option => option.value === next);
      if (match) onChange(match.value);
    }}>
      {options.map(option => <RadioGroup.Item key={option.value} value={option.value} className={styles.item}>
        {option.sketch}
        <span className={styles.caption}>{option.label}
          <RadioGroup.Indicator className={styles.selected}><Icon name="check" size={16} /></RadioGroup.Indicator>
        </span>
      </RadioGroup.Item>)}
    </RadioGroup.Root>
  </div>;
}

function LayoutSample({ layout }: Pick<StorePresentation, "layout">) {
  return <span aria-hidden="true" className={styles.sample} data-layout={layout}>
    {[0, 1, 2, 3].map(key => <span key={key} />)}
  </span>;
}

export function CardSettings({ presentation, update }: {
  presentation: StorePresentation;
  update: (patch: Partial<StorePresentation>) => void;
}) {
  const { layout, ratio, fit, corners } = presentation;
  return <>
    <DesignChoice title="Вид каталога" value={layout} onChange={layout => update({ layout })} options={[
      { value: "grid", label: "Сетка", sketch: <LayoutSample layout="grid" /> },
      { value: "list", label: "Список", sketch: <LayoutSample layout="list" /> },
    ]} />
    <DesignChoice title="Формат фото" value={ratio} onChange={ratio => update({ ratio })} options={[
      { value: "adaptive", label: "Авто" }, { value: "square", label: "Квадрат" }, { value: "portrait", label: "Портрет" },
    ]} />
    <DesignChoice title="Размещение фото" value={fit} onChange={fit => update({ fit })} options={[
      { value: "contain", label: "Целиком" }, { value: "cover", label: "Заполнить" },
    ]} />
    <DesignChoice title="Углы карточек" value={corners} onChange={corners => update({ corners })} options={[
      { value: "rounded", label: "Скруглённые" }, { value: "straight", label: "Прямые" },
    ]} />
  </>;
}
