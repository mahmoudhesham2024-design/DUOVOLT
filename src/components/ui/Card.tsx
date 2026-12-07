import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
}

export const Card: React.FC<CardProps> = ({
  elevated = false,
  className = '',
  children,
  ...props
}) => {
  return (
    <div
      className={`duovolt-card rounded-card border border-border ${
        elevated ? 'bg-surface-elevated' : 'bg-surface'
      } p-5 transition-colors ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
