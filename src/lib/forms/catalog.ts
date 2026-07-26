import type { ParsedFields } from "@/types/app";

/**
 * The small library of kebele forms the MVP can fill.
 *
 * Each form maps to a service in the knowledge base so the assistant can
 * explain fields using the same grounded context, and each field can declare
 * where the document reader should prefill it from.
 */

export type FormFieldType = "text" | "date" | "tel" | "select" | "textarea";

export interface FormFieldOption {
  value: string;
  label_am: string;
  label_en: string;
}

export interface FormField {
  key: string;
  label_am: string;
  label_en: string;
  type: FormFieldType;
  required: boolean;
  help_am: string;
  help_en: string;
  placeholder?: string;
  options?: FormFieldOption[];
  autofillFrom?: keyof ParsedFields;
}

export interface KebeleForm {
  id: string;
  serviceId: string;
  title_am: string;
  title_en: string;
  priceEtb: number;
  /** Printed on the form header, above the title. */
  officeHeader_am: string;
  declaration_am: string;
  declaration_en: string;
  fields: FormField[];
}

const PHONE_FIELD: FormField = {
  key: "phone",
  label_am: "የስልክ ቁጥር",
  label_en: "Phone number",
  type: "tel",
  required: true,
  help_am: "ቀበሌው ሲፈልግዎት የሚደውልበት ቁጥር። በ09 ወይም 07 ይጀምራል።",
  help_en: "The number the kebele will call you on. Starts with 09 or 07.",
  placeholder: "09xxxxxxxx",
  autofillFrom: "phone",
};

const ADDRESS_FIELDS: FormField[] = [
  {
    key: "subcity",
    label_am: "ክፍለ ከተማ",
    label_en: "Sub city",
    type: "text",
    required: true,
    help_am: "በመታወቂያዎ ላይ የተጻፈውን ክፍለ ከተማ ይጻፉ።",
    help_en: "Write the sub city exactly as it appears on your ID.",
  },
  {
    key: "woreda",
    label_am: "ወረዳ",
    label_en: "Woreda",
    type: "text",
    required: true,
    help_am: "የወረዳውን ቁጥር ብቻ ይጻፉ (ለምሳሌ 03)።",
    help_en: "Write only the woreda number (for example 03).",
    autofillFrom: "woreda",
  },
  {
    key: "kebele",
    label_am: "ቀበሌ",
    label_en: "Kebele",
    type: "text",
    required: true,
    help_am: "የቀበሌውን ቁጥር ብቻ ይጻፉ (ለምሳሌ 08)።",
    help_en: "Write only the kebele number (for example 08).",
    autofillFrom: "kebele",
  },
  {
    key: "house_no",
    label_am: "የቤት ቁጥር",
    label_en: "House number",
    type: "text",
    required: false,
    help_am: "በቤትዎ ላይ የተለጠፈው ቁጥር። ከሌለ ባዶ ይተዉት።",
    help_en: "The number posted on your house. Leave blank if there is none.",
  },
];

const NAME_FIELD: FormField = {
  key: "applicant_name",
  label_am: "ሙሉ ስም (የአባት ስም ጨምሮ)",
  label_en: "Full name (including father's name)",
  type: "text",
  required: true,
  help_am: "ሦስቱንም ስሞች በመታወቂያዎ ላይ እንደተጻፉት ይጻፉ።",
  help_en: "Write all three names exactly as they appear on your ID.",
  autofillFrom: "full_name_am",
};

const ID_FIELD: FormField = {
  key: "id_number",
  label_am: "የመታወቂያ ቁጥር",
  label_en: "ID number",
  type: "text",
  required: true,
  help_am: "በመታወቂያዎ ፊት ለፊት ያለው ቁጥር።",
  help_en: "The number on the front of your ID card.",
  autofillFrom: "id_number",
};

const DOB_FIELD: FormField = {
  key: "date_of_birth",
  label_am: "የትውልድ ቀን",
  label_en: "Date of birth",
  type: "text",
  required: true,
  help_am: "ቀን/ወር/ዓመት በሚል ቅደም ተከተል ይጻፉ (ለምሳሌ 12/04/1988)።",
  help_en: "Write it as day/month/year (for example 12/04/1988).",
  placeholder: "12/04/1988",
  autofillFrom: "date_of_birth",
};

export const FORMS: KebeleForm[] = [
  {
    id: "form_residence_certificate",
    serviceId: "svc_residence_certificate",
    title_am: "የመኖሪያ ማረጋገጫ ጥያቄ ቅጽ",
    title_en: "Residence certificate request form",
    priceEtb: 25,
    officeHeader_am: "የቀበሌ አስተዳደር ጽ/ቤት — የነዋሪነት አገልግሎት",
    declaration_am:
      "ከላይ የሰጠሁት መረጃ እውነት እና ትክክል መሆኑን በፊርማዬ አረጋግጣለሁ። የተሳሳተ መረጃ ከሰጠሁ በህግ ተጠያቂ እሆናለሁ።",
    declaration_en:
      "I confirm with my signature that the information above is true and correct, and accept responsibility if it is not.",
    fields: [
      NAME_FIELD,
      ID_FIELD,
      DOB_FIELD,
      {
        key: "sex",
        label_am: "ጾታ",
        label_en: "Sex",
        type: "select",
        required: true,
        help_am: "ከሁለቱ አንዱን ይምረጡ።",
        help_en: "Select one.",
        autofillFrom: "sex",
        options: [
          { value: "ወንድ", label_am: "ወንድ", label_en: "Male" },
          { value: "ሴት", label_am: "ሴት", label_en: "Female" },
        ],
      },
      ...ADDRESS_FIELDS,
      {
        key: "years_of_residence",
        label_am: "በዚህ አድራሻ የኖሩበት ጊዜ (በዓመት)",
        label_en: "Years lived at this address",
        type: "text",
        required: true,
        help_am: "በዚህ ቤት ውስጥ ስንት ዓመት እንደኖሩ ይጻፉ።",
        help_en: "How many years you have lived in this house.",
      },
      {
        key: "purpose",
        label_am: "ደብዳቤው የሚያገለግለው ለምን ነው",
        label_en: "What the letter is for",
        type: "select",
        required: true,
        help_am:
          "ቀበሌው ደብዳቤውን ለማን እንደሚጽፍ ማወቅ ይፈልጋል። ዋናውን ምክንያት ይምረጡ።",
        help_en:
          "The kebele needs to know who the letter is addressed to. Pick the main reason.",
        options: [
          { value: "ባንክ", label_am: "ለባንክ", label_en: "For a bank" },
          { value: "ሥራ", label_am: "ለሥራ ቅጥር", label_en: "For employment" },
          { value: "ትምህርት", label_am: "ለትምህርት ቤት", label_en: "For a school" },
          { value: "ሌላ", label_am: "ሌላ", label_en: "Other" },
        ],
      },
      PHONE_FIELD,
    ],
  },
  {
    id: "form_id_renewal",
    serviceId: "svc_id_renewal",
    title_am: "የመታወቂያ እድሳት ማመልከቻ ቅጽ",
    title_en: "ID renewal application form",
    priceEtb: 35,
    officeHeader_am: "የቀበሌ አስተዳደር ጽ/ቤት — የመታወቂያ አገልግሎት",
    declaration_am:
      "የቀረበው መረጃ ትክክል መሆኑን አረጋግጣለሁ። ያቀረብኩት ፎቶ የእኔ የአሁኑ ፎቶ ነው።",
    declaration_en:
      "I confirm the information provided is correct and the photo submitted is my current photo.",
    fields: [
      NAME_FIELD,
      ID_FIELD,
      DOB_FIELD,
      {
        key: "current_expiry_date",
        label_am: "የአሁኑ መታወቂያ የሚያበቃበት ቀን",
        label_en: "Current ID expiry date",
        type: "text",
        required: true,
        help_am: "በመታወቂያዎ ላይ የተጻፈውን የማብቂያ ቀን ይጻፉ።",
        help_en: "Copy the expiry date printed on your current ID.",
        autofillFrom: "expiry_date",
      },
      ...ADDRESS_FIELDS,
      {
        key: "renewal_reason",
        label_am: "የእድሳት ምክንያት",
        label_en: "Reason for renewal",
        type: "select",
        required: true,
        help_am: "ለምን እያደሱ እንደሆነ ይምረጡ።",
        help_en: "Select why you are renewing.",
        options: [
          {
            value: "ጊዜው አልቋል",
            label_am: "ጊዜው አልቋል / ሊያልቅ ነው",
            label_en: "Expired or expiring",
          },
          { value: "ተበላሽቷል", label_am: "ተበላሽቷል", label_en: "Damaged" },
          {
            value: "መረጃ ተቀይሯል",
            label_am: "አድራሻ/መረጃ ተቀይሯል",
            label_en: "Address or details changed",
          },
        ],
      },
      {
        key: "address_changed",
        label_am: "ካለፈው መታወቂያ ወዲህ አድራሻ ተቀይሯል?",
        label_en: "Has your address changed since the last ID?",
        type: "select",
        required: true,
        help_am:
          "አድራሻ ከተቀየረ ቀበሌው ተጨማሪ የመኖሪያ ማረጋገጫ ሊጠይቅ ይችላል።",
        help_en:
          "If your address changed, the kebele may also ask for a residence certificate.",
        options: [
          { value: "አልተቀየረም", label_am: "አልተቀየረም", label_en: "No" },
          { value: "ተቀይሯል", label_am: "ተቀይሯል", label_en: "Yes" },
        ],
      },
      PHONE_FIELD,
    ],
  },
  {
    id: "form_family_certificate",
    serviceId: "svc_family_certificate",
    title_am: "የቤተሰብ ማስረጃ ጥያቄ ቅጽ",
    title_en: "Family certificate request form",
    priceEtb: 30,
    officeHeader_am: "የቀበሌ አስተዳደር ጽ/ቤት — የቤተሰብ አገልግሎት",
    declaration_am:
      "ከዚህ በታች የዘረዘርኳቸው ሰዎች የቤተሰቤ አባላት መሆናቸውን አረጋግጣለሁ።",
    declaration_en:
      "I confirm that the people listed below are members of my household.",
    fields: [
      {
        ...NAME_FIELD,
        key: "head_of_household",
        label_am: "የቤተሰብ ኃላፊ ሙሉ ስም",
        label_en: "Head of household full name",
      },
      ID_FIELD,
      ...ADDRESS_FIELDS,
      {
        key: "spouse_name",
        label_am: "የባለቤት ሙሉ ስም",
        label_en: "Spouse full name",
        type: "text",
        required: false,
        help_am: "ካላገቡ ወይም የማይመለከትዎ ከሆነ ባዶ ይተዉት።",
        help_en: "Leave blank if not applicable.",
      },
      {
        key: "marriage_cert_no",
        label_am: "የጋብቻ ሰርተፍኬት ቁጥር",
        label_en: "Marriage certificate number",
        type: "text",
        required: false,
        help_am:
          "የጋብቻ ሰርተፍኬት ካለዎት ቁጥሩን ይጻፉ። ቀበሌው ዋናውን ሰርተፍኬት አብረው እንዲያመጡ ይጠይቃል።",
        help_en:
          "If you have a marriage certificate, write its number. The kebele will ask for the original too.",
      },
      {
        key: "members",
        label_am: "የቤተሰብ አባላት (በአንድ መስመር አንድ ሰው)",
        label_en: "Household members (one person per line)",
        type: "textarea",
        required: true,
        help_am:
          "በአንድ መስመር፦ ሙሉ ስም፣ ዝምድና፣ የትውልድ ቀን። ለምሳሌ፦ ሳሙኤል አበበ ከበደ, ልጅ, 03/11/2019",
        help_en:
          "One line each: full name, relationship, date of birth. For example: Samuel Abebe, son, 03/11/2019",
      },
      {
        key: "purpose",
        label_am: "ማስረጃው የሚያገለግለው ለምን ነው",
        label_en: "What the certificate is for",
        type: "select",
        required: true,
        help_am: "ዋናውን ምክንያት ይምረጡ።",
        help_en: "Pick the main reason.",
        options: [
          { value: "ትምህርት", label_am: "ለትምህርት ቤት", label_en: "For a school" },
          { value: "ውርስ", label_am: "ለውርስ ጉዳይ", label_en: "For inheritance" },
          { value: "ባንክ", label_am: "ለባንክ", label_en: "For a bank" },
          { value: "ሌላ", label_am: "ሌላ", label_en: "Other" },
        ],
      },
      PHONE_FIELD,
    ],
  },
];

export function getForm(formId: string): KebeleForm | undefined {
  return FORMS.find((form) => form.id === formId);
}

export function autofillValues(
  form: KebeleForm,
  parsed: ParsedFields
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of form.fields) {
    if (!field.autofillFrom) continue;
    const value = parsed[field.autofillFrom];
    if (!value) continue;
    if (field.type === "select" && field.options) {
      const match = field.options.find(
        (option) =>
          option.value === value ||
          option.label_am === value ||
          option.label_en.toLowerCase() === String(value).toLowerCase()
      );
      if (match) values[field.key] = match.value;
      continue;
    }
    values[field.key] = value;
  }
  return values;
}

export function missingRequiredFields(
  form: KebeleForm,
  values: Record<string, string>
): FormField[] {
  return form.fields.filter(
    (field) => field.required && !(values[field.key] ?? "").trim()
  );
}
