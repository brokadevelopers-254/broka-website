import { LaunchOffers } from "@/components/launch-offers/LaunchOffers";
import { HomeDock } from "@/components/home/HomeDock";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeMarquee } from "@/components/home/HomeMarquee";
import { HomeCategories } from "@/components/home/HomeCategories";
import { HomeSteps } from "@/components/home/HomeSteps";
import { HomeZeno } from "@/components/home/HomeZeno";
import { HomeSellers } from "@/components/home/HomeSellers";
import { HomeApp } from "@/components/home/HomeApp";
import { HomeTrust } from "@/components/home/HomeTrust";
import { HomeFaq } from "@/components/home/HomeFaq";
import { HomeFinale } from "@/components/home/HomeFinale";

/**
 * The homepage in one order: the visitor searches (hero) and sees what the app
 * does with a request (the product stage), finds their category (rails and
 * grid), understands the journey (three steps), meets the assistant (Zeno),
 * sees both sides of the market (sellers, app), has their doubts answered
 * (trust, questions), and only then meets the closing call to action. The
 * dock keeps browse, sell and the app one thumb away on phones.
 */
export default function Home() {
  return (
    <>
      <LaunchOffers />
      <HomeHero />
      <HomeMarquee />
      <HomeCategories />
      <HomeSteps />
      <HomeZeno />
      <HomeSellers />
      <HomeApp />
      <HomeTrust />
      <HomeFaq />
      <HomeFinale />
      <HomeDock />
    </>
  );
}
