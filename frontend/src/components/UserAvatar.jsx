import { useEffect, useState } from 'react';
import { initialsOf } from '../lib/session.js';

const SIZE_CLASS = {
  sm: 'avatar--sm',
  md: '',
  lg: 'avatar--lg',
};

/**
 * صورة المستخدم الشخصية مع fallback تلقائي للأحرف الأولى عند غياب الصورة أو تعذر تحميلها.
 */
export default function UserAvatar({ src, name, size = 'md', className = '' }) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  const sizeClass = SIZE_CLASS[size] || '';
  const hasPhoto = Boolean(src) && !broken;

  return (
    <span className={`avatar ${sizeClass} ${hasPhoto ? 'avatar--photo' : ''} ${className}`.trim()}>
      {hasPhoto ? (
        <img
          src={src}
          alt={name || ''}
          className="avatar__img"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
