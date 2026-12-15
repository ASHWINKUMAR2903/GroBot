import React, { useState, useEffect } from 'react';
import { PEST_META } from '../data/mockGrobotData';

export default function NightVisionSnapshot({
  event,
  compact = false,
  thumb = false,
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [event?.image_url]);

  const liveUrl = event?.image_url && !imgError ? event.image_url : null;
  const pestMeta = event?.pest_type ? PEST_META[event.pest_type] : null;
  const label = pestMeta
    ? `${pestMeta.label} (${Math.round((event.confidence || 0.9) * 100)}%)`
    : 'Captured Frame';
  const pestEmoji = pestMeta ? pestMeta.emoji : '📷';

  const timestampLabel = event?.observed_at
    ? new Date(event.observed_at).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  if (thumb) {
    if (liveUrl) {
      return (
        <img
          src={liveUrl}
          alt={label}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          style={{
            width: '64px',
            height: '44px',
            objectFit: 'cover',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            display: 'block',
          }}
        />
      );
    }

    return (
      <div
        style={{
          width: '64px',
          height: '44px',
          borderRadius: '6px',
          background: 'linear-gradient(135deg, #0b1b14 0%, #143627 100%)',
          border: '1px solid #1d4d38',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <span style={{ fontSize: '18px' }}>{pestEmoji}</span>
      </div>
    );
  }

  return (
    <div
      style={{
        background: 'var(--ir-bg)',
        borderRadius: '10px',
        overflow: 'hidden',
        border: '1px solid #1d3b2d',
        color: '#a7f3d0',
      }}
    >
      {liveUrl ? (
        <div style={{ position: 'relative', height: compact ? '155px' : '250px', background: '#050e0a' }}>
          <img
            src={liveUrl}
            alt={label}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
          />
          <div
            style={{
              position: 'absolute',
              top: '8px',
              left: '10px',
              fontSize: '11px',
              fontWeight: 600,
              background: 'rgba(6, 20, 14, 0.82)',
              padding: '3px 8px',
              borderRadius: '4px',
              border: '1px solid rgba(52,211,153,0.4)',
            }}
          >
            {event.shop_id} · Captured Photo
          </div>
        </div>
      ) : (
        <div
          style={{
            height: compact ? '135px' : '195px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            background: 'radial-gradient(circle, rgba(20,54,39,0.9) 0%, rgba(7,19,13,1) 100%)',
            padding: '16px',
            textAlign: 'center',
          }}
        >
          <span style={{ fontSize: compact ? '28px' : '36px' }}>{pestEmoji}</span>
          <div style={{ fontSize: '13px', fontWeight: 600, color: '#d1fae5' }}>
            {label}
          </div>
          <div style={{ fontSize: '11.5px', color: '#6ee7b7' }}>
            {imgError ? 'Photo file not stored for this record' : 'Camera record preview'}
          </div>
        </div>
      )}

      <div
        style={{
          padding: '7px 10px',
          fontSize: '11.5px',
          background: '#050e0a',
          borderTop: '1px solid #163024',
          color: '#86efac',
          display: 'flex',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {event?.location || 'Store Floor'} · {timestampLabel}
        </span>
        <span style={{ color: '#6ee7b7', flexShrink: 0, fontWeight: 600 }}>
          {liveUrl ? 'CLOUD PHOTO' : 'RECORD ONLY'}
        </span>
      </div>
    </div>
  );
}
