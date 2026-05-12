with open(r'c:\Users\Prash\Desktop\DSA TRACKER\frontend\css\main.css', 'a', encoding='utf-8') as f:
    f.write('''

/* Dark mode toggle button */
.theme-toggle-btn {
  background: none;
  border: 1.5px solid var(--color-border);
  border-radius: var(--radius-md);
  width: 36px;
  height: 36px;
  cursor: pointer;
  font-size: 1rem;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--transition-fast);
  color: var(--color-text-muted);
}
.theme-toggle-btn:hover {
  border-color: var(--color-primary);
  background: var(--color-primary-light);
}

mark.search-highlight {
  background: #fef08a;
  color: inherit;
  border-radius: 2px;
  padding: 0 2px;
}

[data-theme="dark"] mark.search-highlight {
  background: #854d0e;
  color: #fef9c3;
}
''')
