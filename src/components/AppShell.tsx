"use client";

import React, { useState } from "react";
import { AuthModal } from "./AuthModal";
import { CreatePostModal } from "./CreatePostModal";
import { Navbar } from "./Navbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="lumia-ambient-bg min-h-screen">
      <div className="mx-auto flex max-w-6xl flex-col md:flex-row">
        <Navbar onOpenCreate={() => setCreateOpen(true)} />
        <main className="min-w-0 flex-1 px-4 pb-24 pt-6 md:px-8 md:pb-12">
          {children}
        </main>
      </div>

      <AuthModal />
      <CreatePostModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          window.dispatchEvent(new CustomEvent("lumia:post-created"));
        }}
      />
    </div>
  );
}
