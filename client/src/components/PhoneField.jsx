// A mobile number field as on the registration page: E.164 value (e.g. "+393401234567", '' when empty), country
// menu with its calling code and an example number as placeholder. Used by the staff booking (HikerPanel) and by the
// party members of a hike. `label` may be a node (e.g. with a visually hidden prefix); `countryLabel` names the
// country menu (default "Country"), so several phone fields on one page can be told apart.
import { Smartphone } from 'lucide-react';
import { useState } from 'react';
import PhoneInput from 'react-phone-number-input';
import flags from 'react-phone-number-input/flags';
import 'react-phone-number-input/style.css'; // as in RegisterPage: without it the flag fills the whole width
import { countryLabels, examplePhone } from '../utils/phone.js';
import FormField from './FormField.jsx';
import PhoneCountrySelect from './PhoneCountrySelect.jsx';

const DEFAULT_PHONE_COUNTRY = 'IT';

export default function PhoneField({
  id, label, countryLabel = 'Country', help, value, onChange, onBlur, error, required,
}) {
  const [country, setCountry] = useState(DEFAULT_PHONE_COUNTRY);
  return (
    <FormField
      id={id}
      as={PhoneInput}
      label={label}
      icon={Smartphone}
      help={help}
      defaultCountry={DEFAULT_PHONE_COUNTRY}
      addInternationalOption={false}
      labels={countryLabels}
      flags={flags}
      countrySelectComponent={PhoneCountrySelect}
      countrySelectProps={{ 'aria-label': countryLabel }}
      onCountryChange={setCountry}
      placeholder={examplePhone(country)}
      initialValueFormat="national"
      focusInputOnCountrySelection={false}
      autoComplete="off"
      value={value || undefined}
      onChange={(phone) => onChange(phone ?? '')}
      onBlur={onBlur}
      required={required}
      error={error}
    />
  );
}
