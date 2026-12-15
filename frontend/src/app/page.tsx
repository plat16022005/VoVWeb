"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { soundEngine } from "@/services/audio.service";

import StarCanvas from "@/components/common/StarCanvas";
import Navbar from "@/components/home/Navbar";
import HeroSection from "@/components/home/HeroSection";
import MilestoneSection from "@/components/home/MilestoneSection";
import NewsSection from "@/components/home/NewsSection";
import CharacterShowcase from "@/components/home/CharacterShowcase";
import WorldSection from "@/components/home/WorldSection";
import LeaderboardSection from "@/components/home/LeaderboardSection";
import MediaGallery from "@/components/home/MediaGallery";
import CommunitySection from "@/components/home/CommunitySection";
import Footer from "@/components/home/Footer";

import TrailerModal from "@/components/modals/TrailerModal";
import GiftcodeModal from "@/components/modals/GiftcodeModal";
import DownloadModal from "@/components/modals/DownloadModal";
import {
  GameReleaseConfig,
  webGameService,
} from "@/services/webGame.service";

export default function HonkaiStarRailHome() {
  // Global & Audio States
  const [bgmPlaying, setBgmPlaying] = useState(false);
  const [serverOnline, setServerOnline] = useState(true);
  const [releaseConfig, setReleaseConfig] = useState<GameReleaseConfig | null>(
    null
  );
  const router = useRouter();

  // Modals
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [trailerModalOpen, setTrailerModalOpen] = useState(false);
  const [rewardsModalOpen, setRewardsModalOpen] = useState(false);

  // Check backend health and load release download/trailer config on mount
  useEffect(() => {
    let isSubscribed = true;

    fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api"}/health`)
      .then((res) => {
        if (isSubscribed) setServerOnline(res.ok);
      })
      .catch(() => {
        if (isSubscribed) setServerOnline(false);
      });

    webGameService
      .getReleaseConfig()
      .then((cfg) => {
        if (isSubscribed) setReleaseConfig(cfg);
      })
      .catch(() => {
        // Fallback smoothly when backend is unreachable
      });

    return () => {
      isSubscribed = false;
    };
  }, []);

  // Handle BGM Toggle
  const handleToggleBgm = () => {
    soundEngine.playClick();
    const playing = soundEngine.toggleBgm((state) => {
      setBgmPlaying(state);
    });
    setBgmPlaying(playing);
  };

  const handleOpenGame = () => router.push("/play");

  return (
    <div className="relative w-full min-h-screen flex flex-col items-center bg-[#04050d] text-[#e8eaf6] overflow-x-hidden selection:bg-[#f5c767] selection:text-[#04050d]">
      {/* Background Starry Particles */}
      <StarCanvas />

      {/* Top Navbar */}
      <Navbar
        bgmPlaying={bgmPlaying}
        onToggleBgm={handleToggleBgm}
        onOpenPlayModal={handleOpenGame}
      />

      {/* Hero Cinematic Section */}
      <HeroSection
        serverOnline={serverOnline}
        onOpenDownloadModal={() => setDownloadModalOpen(true)}
        onOpenTrailerModal={() => setTrailerModalOpen(true)}
      />

      {/* Pre-registration Milestones */}
      <MilestoneSection
        onOpenRewardsModal={() => setRewardsModalOpen(true)}
      />

      {/* News & Events */}
      <NewsSection
        onOpenTrailerModal={() => setTrailerModalOpen(true)}
        onOpenPlayModal={handleOpenGame}
      />

      {/* Interactive 2.5D Characters Showcase */}
      <CharacterShowcase onOpenPlayModal={handleOpenGame} />

      {/* World Expedition */}
      <WorldSection />

      {/* Hall of Fame / Leaderboard */}
      <LeaderboardSection
        onOpenPlayModal={handleOpenGame}
      />

      {/* Wallpapers & Media */}
      <MediaGallery />

      {/* Community & Socials */}
      <CommunitySection />

      {/* Footer */}
      <Footer />

      {/* Modals */}
      <DownloadModal
        isOpen={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        releaseConfig={releaseConfig}
        onPlayWeb={handleOpenGame}
      />

      <TrailerModal
        isOpen={trailerModalOpen}
        onClose={() => setTrailerModalOpen(false)}
        onOpenPlayModal={handleOpenGame}
        releaseConfig={releaseConfig}
      />

      <GiftcodeModal
        isOpen={rewardsModalOpen}
        onClose={() => setRewardsModalOpen(false)}
      />
    </div>
  );
}
