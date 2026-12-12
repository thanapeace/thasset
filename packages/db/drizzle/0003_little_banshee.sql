ALTER TABLE "categories" ALTER COLUMN "icon" SET DEFAULT 'other';--> statement-breakpoint
-- categories.icon: emoji → Phosphor icon key (see CATEGORY_ICON_KEYS in @tessa/shared)
UPDATE "categories" SET "icon" = CASE
  WHEN "icon" = '💼' THEN 'briefcase'
  WHEN "icon" = '🎁' THEN 'gift'
  WHEN "icon" = '🧩' THEN 'puzzle'
  WHEN "icon" = '🌱' THEN 'sprout'
  WHEN "icon" = '🏠' AND "kind" = 'income' THEN 'rent'
  WHEN "icon" = '🏠' THEN 'home'
  WHEN "icon" = '↩️' THEN 'refund'
  WHEN "icon" = '🍜' THEN 'food'
  WHEN "icon" = '🚇' THEN 'train'
  WHEN "icon" = '💡' THEN 'bulb'
  WHEN "icon" = '🛍️' THEN 'shopping'
  WHEN "icon" = '🩺' THEN 'health'
  WHEN "icon" = '🛡️' THEN 'shield'
  WHEN "icon" = '📚' THEN 'books'
  WHEN "icon" = '✈️' THEN 'travel'
  WHEN "icon" = '👨‍👩‍👧' THEN 'family'
  WHEN "icon" = '🧾' THEN 'receipt'
  WHEN "icon" = '🏛️' THEN 'bank'
  ELSE 'other'
END
WHERE "icon" NOT IN ('briefcase','gift','puzzle','sprout','rent','refund','coins','piggy-bank','chart','food','coffee','groceries','train','car','fuel','home','bulb','phone','shopping','clothes','health','shield','books','travel','game','family','baby','pet','heart','receipt','bank','tools','other');
