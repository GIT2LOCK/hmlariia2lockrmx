import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MultiSelectFilter } from "./MultiSelectFilter";

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as any;
Element.prototype.scrollIntoView ??= vi.fn();

const options = [{ value: "1", label: "ACME" }, { value: "2", label: "BRAVA" }, { value: "3", label: "PETCARE" }];
const Harness = ({ spy }: { spy: (v: string[]) => void }) => {
  const [v, setV] = useState<string[]>([]);
  return <MultiSelectFilter values={v} onChange={(n) => { setV(n); spy(n); }} options={options} placeholder="Empresa" allLabel="Todas as empresas" />;
};

describe("filtro de empresas", () => {
  it("permite escolher uma ou mais empresas e limpar", () => {
    const spy = vi.fn();
    render(<Harness spy={spy} />);
    const trigger = screen.getByRole("combobox", { name: "Empresa" });
    expect(trigger).toHaveTextContent("Todas as empresas");
    fireEvent.click(trigger);
    fireEvent.click(screen.getByText("ACME"));
    expect(spy).toHaveBeenLastCalledWith(["1"]);
    fireEvent.click(screen.getByText("PETCARE"));
    expect(spy).toHaveBeenLastCalledWith(["1", "3"]);
    expect(trigger).toHaveTextContent("2 selecionadas");
    fireEvent.click(screen.getByText("Limpar seleção"));
    expect(spy).toHaveBeenLastCalledWith([]);
  });
});
