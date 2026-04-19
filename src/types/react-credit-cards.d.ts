declare module 'react-credit-cards' {
  import type { ComponentType } from 'react';

  export interface ReactCreditCardsProps {
    acceptedCards?: string[];
    callback?: (type: unknown, isValid: boolean) => void;
    cvc: string | number;
    expiry: string | number;
    focused?: 'name' | 'number' | 'expiry' | 'cvc';
    issuer?: string;
    locale?: { valid?: string };
    name: string;
    number: string | number;
    placeholders?: { name?: string };
    preview?: boolean;
  }

  const Cards: ComponentType<ReactCreditCardsProps>;
  export default Cards;
}
