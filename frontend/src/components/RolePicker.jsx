import { IconCoachDuo, IconStudentDuo } from './Icons';
import { useT } from '../i18n/index.js';

const ROLE_OPTIONS = [
  { value: 'student', label: 'طالب', sub: 'تدريب ومحاكاة', Icon: IconStudentDuo },
  { value: 'coach', label: 'مدرب', sub: 'متابعة فريق', Icon: IconCoachDuo },
];

export default function RolePicker({ value, onChange }) {
  const t = useT();
  return (
    <div className="role-picker" role="radiogroup" aria-label={t('نوع الحساب')}>
      {ROLE_OPTIONS.map(({ value: optValue, label, sub, Icon }) => {
        const active = value === optValue;
        return (
          <button
            key={optValue}
            type="button"
            role="radio"
            aria-checked={active}
            className={`role-picker__opt${active ? ' role-picker__opt--active' : ''}`}
            onClick={() => onChange(optValue)}
          >
            <span className="role-picker__icon" aria-hidden="true">
              <Icon width={20} height={20} />
            </span>
            <span className="role-picker__text">
              <strong>{t(label)}</strong>
              <small>{t(sub)}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}
