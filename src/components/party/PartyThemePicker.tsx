import React, { useRef, useState } from 'react';
import { Check, ImagePlus, Link2, Loader2, Trash2, Upload } from 'lucide-react';
import {
  PARTY_ROOM_THEMES,
  type PartyThemeId,
} from '../../config/partyRoomThemes';
import { uploadPartyBackgroundImage } from '../../services/storageService';

interface PartyThemePickerProps {
  selectedThemeId: string;
  customBackgroundImage: string;
  busy?: boolean;
  compact?: boolean;
  onSelectTheme: (themeId: PartyThemeId, customImageUrl?: string) => void | Promise<void>;
}

export const PartyThemePicker: React.FC<PartyThemePickerProps> = ({
  selectedThemeId,
  customBackgroundImage,
  busy = false,
  compact = false,
  onSelectTheme,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [urlInput, setUrlInput] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose a valid image file (JPG, PNG, or WebP).');
      return;
    }

    setUploading(true);
    setUploadProgress(10);
    setErrorMsg(null);
    try {
      const uploadedUrl = await uploadPartyBackgroundImage(file, (pct) => {
        setUploadProgress(Math.max(10, Math.min(100, Math.round(pct))));
      });
      if (!uploadedUrl) {
        throw new Error('Could not process image.');
      }
      await onSelectTheme('custom', uploadedUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not upload custom background. Try a smaller photo.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleApplyUrl = async () => {
    const clean = urlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\//i.test(clean)) {
      setErrorMsg('Please enter a valid https:// image link.');
      return;
    }
    setErrorMsg(null);
    await onSelectTheme('custom', clean);
    setUrlInput('');
    setShowUrlInput(false);
  };

  const isCustomActive = selectedThemeId === 'custom' && Boolean(customBackgroundImage);

  return (
    <div className="space-y-4" data-testid="party-theme-picker">
      {/* Custom Background Upload Section */}
      <div className="p-3 rounded-2xl bg-white/[0.06] border border-purple-300/20 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <ImagePlus className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Custom Background</span>
            </h4>
            <p className="text-[11px] text-purple-200/70 mt-0.5">
              Upload a photo from your device or paste an image link
            </p>
          </div>
          {isCustomActive && (
            <button
              type="button"
              disabled={busy || uploading}
              onClick={() => void onSelectTheme('royal_violet', '')}
              data-testid="party-theme-clear-custom"
              className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-[11px] font-bold text-rose-100 flex items-center gap-1 shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Custom Preview Strip if Active */}
        {isCustomActive && (
          <div className="relative h-20 rounded-xl overflow-hidden border border-amber-300/50">
            <img
              src={customBackgroundImage}
              alt="Custom room background"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-end justify-between p-2">
              <span className="text-[11px] font-bold text-white">Active Custom Photo</span>
              <span className="w-5 h-5 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center">
                <Check className="w-3 h-3" />
              </span>
            </div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          data-testid="party-custom-bg-file-input"
          className="hidden"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy || uploading}
            data-testid="party-custom-bg-upload-btn"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-[#8B20FF] to-[#FA26A0] hover:brightness-110 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Uploading {uploadProgress}%</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={busy || uploading}
            data-testid="party-custom-bg-url-toggle"
            onClick={() => setShowUrlInput((v) => !v)}
            className="min-h-[40px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-purple-300/20 text-purple-100 text-xs font-bold flex items-center gap-1.5 shrink-0"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>URL</span>
          </button>
        </div>

        {showUrlInput && (
          <div className="flex items-center gap-1.5 pt-0.5">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/background.jpg"
              data-testid="party-custom-bg-url-input"
              className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-black/35 border border-purple-300/25 text-xs text-white placeholder:text-purple-200/45 focus:outline-none focus:border-purple-400"
            />
            <button
              type="button"
              disabled={!urlInput.trim() || busy || uploading}
              data-testid="party-custom-bg-url-apply"
              onClick={() => void handleApplyUrl()}
              className="h-9 px-3 rounded-xl bg-[#8B20FF] disabled:opacity-40 text-white text-xs font-bold shrink-0"
            >
              Apply
            </button>
          </div>
        )}

        {errorMsg && (
          <p className="text-[11px] text-rose-300 font-medium">{errorMsg}</p>
        )}
      </div>

      {/* 10 Curated Scenic & Atmospheric Themes */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-white">Room Themes ({PARTY_ROOM_THEMES.length})</h4>
          <span className="text-[10px] text-purple-200/65">Updates live for everyone</span>
        </div>

        <div className={`grid ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-2.5`}>
          {PARTY_ROOM_THEMES.map((theme) => {
            const active = !isCustomActive && selectedThemeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                disabled={busy || uploading}
                data-testid={`party-theme-${theme.id}`}
                onClick={() => void onSelectTheme(theme.id, '')}
                className={`group relative overflow-hidden rounded-2xl border text-left transition-all active:scale-[0.98] ${
                  compact ? 'h-24' : 'h-28'
                } ${
                  active
                    ? 'border-amber-300 ring-2 ring-amber-300/45 shadow-[0_0_18px_rgba(251,191,36,0.3)]'
                    : 'border-purple-300/20 hover:border-purple-300/50'
                }`}
                style={{ background: theme.backdropStyle }}
              >
                {theme.image && (
                  <img
                    src={theme.image}
                    alt={theme.name}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15" />

                {active && (
                  <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}

                <div className="relative z-10 h-full flex flex-col justify-end p-2.5">
                  <p className="text-xs font-extrabold text-white drop-shadow truncate">
                    {theme.name}
                  </p>
                  <p className="text-[10px] text-white/75 truncate leading-tight">
                    {theme.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
