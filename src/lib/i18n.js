import { createContext, useContext } from "react";
import english from "./en.json";

export const Language = createContext("de");
export const translate = (language, value) =>
  language === "en" && Object.hasOwn(english, value) ? english[value] : value;
export function useText() {
  const language = useContext(Language);
  return (text, params) => {
    const label = translate(language, text);
    return params
      ? label.replace(/\{(\w+)\}/g, (_, key) => params[key])
      : label;
  };
}
