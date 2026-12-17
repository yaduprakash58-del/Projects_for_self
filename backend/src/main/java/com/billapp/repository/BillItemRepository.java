package com.billapp.repository;

import com.billapp.entity.BillItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;

@Repository
public interface BillItemRepository extends JpaRepository<BillItem, Long> {

    /** One row per distinct item description (case/space-insensitive), as used before. */
    interface ItemSuggestionView {
        String getDescription();
        String getUnit();
        BigDecimal getUnitPrice();
        Long getTimesUsed();
    }

    /**
     * Distinct descriptions from past bill items with the unit and unit price of their most
     * recent use, most frequently used first. Aggregated in the database so only the
     * suggestion rows (at most 200) are loaded, not every bill item.
     */
    @Query(nativeQuery = true, value = """
            WITH ranked AS (
                SELECT TRIM(bi.description) AS description,
                       bi.unit,
                       bi.unit_price,
                       COUNT(*) OVER (PARTITION BY LOWER(TRIM(bi.description))) AS times_used,
                       ROW_NUMBER() OVER (PARTITION BY LOWER(TRIM(bi.description))
                                          ORDER BY b.created_at DESC NULLS LAST, bi.id DESC) AS rn
                FROM bill_items bi
                JOIN bills b ON b.id = bi.bill_id
                WHERE TRIM(bi.description) <> ''
            )
            SELECT description AS "description", unit AS "unit",
                   unit_price AS "unitPrice", times_used AS "timesUsed"
            FROM ranked
            WHERE rn = 1
            ORDER BY times_used DESC, description
            LIMIT 200
            """)
    List<ItemSuggestionView> findItemSuggestions();
}
