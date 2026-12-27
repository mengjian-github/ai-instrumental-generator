import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import BackgroundMusicWorkflowPage from "./BackgroundMusicWorkflowPage";
import PodcastIntroMusicPage from "./PodcastIntroMusicPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import StudyBeatsPage from "./StudyBeatsPage";
import RoyaltyFreeInstrumentalPage from "./RoyaltyFreeInstrumentalPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/lo-fi-study-beats/": StudyBeatsPage,
  "/background-music-workflow/": BackgroundMusicWorkflowPage,
  "/podcast-intro-music/": PodcastIntroMusicPage,
  "/royalty-free-ai-instrumental-generator/": RoyaltyFreeInstrumentalPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
};

