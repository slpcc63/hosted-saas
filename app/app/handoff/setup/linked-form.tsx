import { findObjectType, objectTypes, type ChecklistItem, type ObjectSettingField } from "@/packages/closeout-core";

import { setItemObjectAction } from "./actions";

function SettingField({ field, id, value }: { field: ObjectSettingField; id: string; value: string | boolean | undefined }) {
  const fieldId = `${id}-${field.name}`;
  if (field.input === "yes_no") {
    return (
      <div className="doxle-field">
        <label className="handoff-option" htmlFor={fieldId}>
          <input defaultChecked={value === true} id={fieldId} name={field.name} type="checkbox" value="yes" /> {field.label}
        </label>
        {field.help ? <p className="doxle-field-help">{field.help}</p> : null}
      </div>
    );
  }
  if (field.input === "choice") {
    return (
      <fieldset className="doxle-field">
        <legend>{field.label}</legend>
        {field.options.map((option) => (
          <label className="handoff-option" key={option.value}>
            <input defaultChecked={value === option.value} name={field.name} type="radio" value={option.value} /> {option.label}
          </label>
        ))}
        {field.help ? <p className="doxle-field-help">{field.help}</p> : null}
      </fieldset>
    );
  }
  return (
    <div className="doxle-field">
      <label htmlFor={fieldId}>{field.label}</label>
      <input defaultValue={typeof value === "string" ? value : ""} id={fieldId} inputMode="decimal" name={field.name} placeholder="5.00" />
      {field.help ? <p className="doxle-field-help">{field.help}</p> : null}
    </div>
  );
}

// "Linked form" on a checklist item: pick an object type (e.g. the register count form) and its manager settings.
export function LinkedForm({ item, base }: { item: ChecklistItem; base: Record<string, string> }) {
  if (item.kind !== "task") return null;
  const linked = findObjectType(item.objectType);
  const id = `item-${item.id}-object`;
  return (
    <details className="handoff-linked" open={Boolean(linked)}>
      <summary>{linked ? `Linked form: ${linked.label}` : "+ Link a form to this item"}</summary>
      {linked ? <p className="doxle-field-help">{linked.describeSettings(parsedOrDefault(linked, item.objectSettings))}. The item checks itself once the form is filled in.</p> : null}
      {objectTypes.map((type) => {
        const settings = parsedOrDefault(type, linked?.type === type.type ? item.objectSettings : {});
        const values = type.settingsFormValues(settings);
        return (
          <form action={setItemObjectAction} className="doxle-form" key={type.type}>
            <Hidden values={{ ...base, itemId: item.id, objectType: type.type }} />
            {linked ? null : <p className="doxle-field-help"><strong>{type.label}.</strong> {type.description}</p>}
            {type.settingFields.map((field) => (
              <SettingField field={field} id={`${id}-${type.type}`} key={field.name} value={values[field.name]} />
            ))}
            <div className="doxle-form-actions">
              <button className="pill primary pill-button" type="submit">{linked?.type === type.type ? "Save form settings" : `Link the ${type.label.toLowerCase()}`}</button>
            </div>
          </form>
        );
      })}
      {linked ? (
        <form action={setItemObjectAction}>
          <Hidden values={{ ...base, itemId: item.id, objectType: "" }} />
          <button className="pill pill-button" type="submit">Unlink the form</button>
        </form>
      ) : null}
    </details>
  );
}

function parsedOrDefault<S>(type: { parseSettings(raw: Record<string, unknown>): { ok: true; value: S } | { ok: false }; defaultSettings: S }, raw: Record<string, unknown>): S {
  const parsed = type.parseSettings(raw);
  return parsed.ok ? parsed.value : type.defaultSettings;
}

function Hidden({ values }: { values: Record<string, string> }) {
  return <>{Object.entries(values).map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}</>;
}
