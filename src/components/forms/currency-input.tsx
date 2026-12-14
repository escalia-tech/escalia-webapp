import type { ComponentProps } from "react";

import type { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";

/** Currency affordance for dollar amounts while leaving parsing and field names with the caller. */
export function CurrencyInput(props: ComponentProps<typeof Input>) {
  return (
    <InputGroup>
      <InputGroupAddon>
        <InputGroupText>$</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput {...props} inputMode="decimal" className="tabular-nums" />
    </InputGroup>
  );
}
