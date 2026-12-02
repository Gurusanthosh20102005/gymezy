import React from 'react';
import { TimePicker } from 'antd';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

const TIME_FORMAT = 'hh:mm A';

/**
 * Parse a 12-hour ('hh:mm A') or 24-hour ('HH:mm') time string into minutes since midnight.
 */
export const parseTimeStringToMinutes = (raw) => {
  if (!raw) return -1;
  if (dayjs.isDayjs(raw)) {
    return raw.hour() * 60 + raw.minute();
  }
  const str = String(raw).trim();
  const parsed = dayjs(str, [TIME_FORMAT, 'h:mm A', 'hh:mm a', 'h:mm a', 'HH:mm'], true);
  if (parsed.isValid()) {
    return parsed.hour() * 60 + parsed.minute();
  }
  const loose = dayjs(str, [TIME_FORMAT, 'h:mm A', 'HH:mm']);
  return loose.isValid() ? loose.hour() * 60 + loose.minute() : -1;
};

/**
 * Ant Design TimePicker wrapper that reads/writes 'hh:mm A' strings (e.g. '06:00 AM').
 */
const StringTimePicker = ({ value, onChange, style, size = 'middle', placeholder = 'Select time', ...rest }) => {
  const dayjsValue = React.useMemo(() => {
    if (!value) return null;
    if (dayjs.isDayjs(value)) return value;
    const parsed = dayjs(String(value).trim(), [TIME_FORMAT, 'h:mm A', 'hh:mm a', 'h:mm a', 'HH:mm'], true);
    if (parsed.isValid()) return parsed;
    const loose = dayjs(String(value).trim(), [TIME_FORMAT, 'h:mm A', 'HH:mm']);
    return loose.isValid() ? loose : null;
  }, [value]);

  return (
    <TimePicker
      use12Hours
      format={TIME_FORMAT}
      value={dayjsValue}
      onChange={(next) => {
        onChange?.(next ? next.format(TIME_FORMAT) : '');
      }}
      allowClear={false}
      needConfirm={false}
      size={size}
      placeholder={placeholder}
      style={{ width: '100%', ...style }}
      {...rest}
    />
  );
};

export default StringTimePicker;
