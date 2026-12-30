import type { AppLocale } from "@/i18n/routing";

import type applications from "../../messages/fr-CA/applications.json";
import type assist from "../../messages/fr-CA/assist.json";
import type auth from "../../messages/fr-CA/auth.json";
import type buildings from "../../messages/fr-CA/buildings.json";
import type common from "../../messages/fr-CA/common.json";
import type contracts from "../../messages/fr-CA/contracts.json";
import type dashboard from "../../messages/fr-CA/dashboard.json";
import type documents from "../../messages/fr-CA/documents.json";
import type errors from "../../messages/fr-CA/errors.json";
import type feedback from "../../messages/fr-CA/feedback.json";
import type gallery from "../../messages/fr-CA/gallery.json";
import type help from "../../messages/fr-CA/help.json";
import type imports from "../../messages/fr-CA/imports.json";
import type leases from "../../messages/fr-CA/leases.json";
import type legal from "../../messages/fr-CA/legal.json";
import type listings from "../../messages/fr-CA/listings.json";
import type messages from "../../messages/fr-CA/messages.json";
import type modules from "../../messages/fr-CA/modules.json";
import type notices from "../../messages/fr-CA/notices.json";
import type organization from "../../messages/fr-CA/organization.json";
import type payments from "../../messages/fr-CA/payments.json";
import type portfolio from "../../messages/fr-CA/portfolio.json";
import type repairs from "../../messages/fr-CA/repairs.json";
import type rights from "../../messages/fr-CA/rights.json";
import type rules from "../../messages/fr-CA/rules.json";
import type settings from "../../messages/fr-CA/settings.json";
import type shell from "../../messages/fr-CA/shell.json";
import type showings from "../../messages/fr-CA/showings.json";
import type signing from "../../messages/fr-CA/signing.json";

/** fr-CA is the reference catalogue: its JSON files define the typed message keys (en-CA must match). */
declare module "next-intl" {
  interface AppConfig {
    Locale: AppLocale;
    Messages: {
      common: typeof common;
      assist: typeof assist;
      help: typeof help;
      shell: typeof shell;
      auth: typeof auth;
      legal: typeof legal;
      dashboard: typeof dashboard;
      buildings: typeof buildings;
      rights: typeof rights;
      rules: typeof rules;
      payments: typeof payments;
      contracts: typeof contracts;
      portfolio: typeof portfolio;
      documents: typeof documents;
      leases: typeof leases;
      messages: typeof messages;
      listings: typeof listings;
      applications: typeof applications;
      showings: typeof showings;
      repairs: typeof repairs;
      notices: typeof notices;
      imports: typeof imports;
      signing: typeof signing;
      settings: typeof settings;
      organization: typeof organization;
      errors: typeof errors;
      feedback: typeof feedback;
      modules: typeof modules;
      gallery: typeof gallery;
    };
  }
}
