/** The app's icon: the indigo cube on a white tile. */
export const Logo = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
    <rect width="34" height="34" rx="8.5" fill="#fff" />
    <path
      fill="#324398"
      transform="translate(5 5)"
      d="M12 1L21.5 6.5V17.5L12 23L2.5 17.5V6.5L12 1ZM4.5 7.65788V16.3469L12 20.689V12L4.5 7.65788Z"
    />
  </svg>
);
