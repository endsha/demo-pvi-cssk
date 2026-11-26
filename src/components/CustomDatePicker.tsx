import { DatePicker } from 'antd';
import type { DatePickerProps } from 'antd';
import type { KeyboardEvent } from 'react';

function handleDateKeyDown(e: KeyboardEvent<HTMLElement>) {
  const input = e.currentTarget as HTMLInputElement;
  const value = input.value;
  const key = e.key;

  if (!/^\d$/.test(key)) return;

  if (value === '' && parseInt(key) > 3) {
    e.preventDefault();
    input.value = `0${key}/`;
  } else if (value.length === 2 && !value.includes('/')) {
    input.value = value + '/';
  } else if (value.length === 3 && value.endsWith('/')) {
    if (parseInt(key) > 1) {
      e.preventDefault();
      input.value = value + `0${key}/`;
    }
  } else if (value.length === 5 && value.split('/').length === 2) {
    input.value = value + '/';
  }
}

export function CustomDatePicker(props: DatePickerProps) {
  return (
    <DatePicker
      format="DD/MM/YYYY"
      placeholder="DD/MM/YYYY"
      onKeyDown={handleDateKeyDown}
      inputReadOnly={false}
      {...props}
      style={{ width: '100%', borderRadius: 8, ...props.style }}
    />
  );
}
