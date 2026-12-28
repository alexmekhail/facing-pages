-- 003_pdf_pages: daily count of PDF pages read for demo visitors (docs/decisions.md D15).

ALTER TABLE demo_usage ADD COLUMN pdf_pages integer NOT NULL DEFAULT 0;
