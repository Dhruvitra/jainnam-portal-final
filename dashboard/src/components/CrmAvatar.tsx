import { useState, useEffect } from 'react';

export function CrmAvatar({
  name,
  pictureUrl,
  size = 34,
}: {
  name?: string | null;
  pictureUrl?: string | null;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [pictureUrl]);

  const initials = (name || 'U').slice(0, 2).toUpperCase();

  return (
    <span
      className="crm-avatar"
      style={size !== 34 ? { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) } : undefined}
    >
      {pictureUrl && !imgFailed ? (
        <img
          src={pictureUrl}
          alt={name || 'Avatar'}
          onError={() => setImgFailed(true)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
