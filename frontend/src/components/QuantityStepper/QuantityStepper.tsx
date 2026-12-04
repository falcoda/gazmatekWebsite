import "./QuantityStepper.scss";

import { useTranslation } from "react-i18next";
import { FiMinus, FiPlus } from "react-icons/fi";

const MAX_QUANTITY = 10;

interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  max?: number;
}

/** Minus / value / plus control for an item quantity, from 1 to `max`. */
const QuantityStepper = ({
  value,
  onChange,
  disabled = false,
  max = MAX_QUANTITY,
}: QuantityStepperProps) => {
  const { t } = useTranslation();

  return (
    <div
      className="quantityStepper"
      role="group"
      aria-label={t("shop.quantity")}
    >
      <button
        type="button"
        aria-label={t("shop.quantityDecrease")}
        disabled={disabled || value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <FiMinus aria-hidden />
      </button>
      <output aria-live="polite">{value}</output>
      <button
        type="button"
        aria-label={t("shop.quantityIncrease")}
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      >
        <FiPlus aria-hidden />
      </button>
    </div>
  );
};

export default QuantityStepper;
