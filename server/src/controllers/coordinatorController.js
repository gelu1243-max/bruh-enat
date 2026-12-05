
const pool = require("../config/db");

const getCoordinatorQueue = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                q.id AS queue_id,
                q.report_id,
                q.reason,
                q.status,
                q.created_at,
                q.assigned_coordinator_id,
                r.area_id,
                r.language
             FROM coordinator_queue q
             JOIN reports r
                ON r.id = q.report_id
             WHERE q.status IN ('open', 'assigned')
             ORDER BY q.created_at ASC`
        );

        return res.status(200).json({
            success: true,
            count: result.rows.length,
            queue: result.rows
        });

    } catch (error) {
        console.error("Coordinator queue error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve coordinator queue"
        });
    }
};

const assignQueueItem = async (req, res) => {
    const { queueId } = req.params;
    const coordinatorId = req.organizationUser.user_id;

    try {
        const result = await pool.query(
            `UPDATE coordinator_queue
             SET assigned_coordinator_id = $1,
                 status = 'assigned'
             WHERE id = $2
               AND status = 'open'
             RETURNING id, assigned_coordinator_id, status`,
            [coordinatorId, queueId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Open queue item not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Queue item assigned successfully",
            assignment: result.rows[0]
        });

    } catch (error) {
        console.error("Queue assignment error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to assign queue item"
        });
    }
};

const completeQueueItem = async (req, res) => {
    const { queueId } = req.params;
    const coordinatorId = req.organizationUser.user_id;

    try {
        const result = await pool.query(
            `UPDATE coordinator_queue
             SET status = 'completed'
             WHERE id = $1
               AND assigned_coordinator_id = $2
               AND status = 'assigned'
             RETURNING id, status`,
            [queueId, coordinatorId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Assigned queue item not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Queue item completed successfully",
            queueItem: result.rows[0]
        });

    } catch (error) {
        console.error("Complete queue item error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to complete queue item"
        });
    }
};



module.exports = {
    getCoordinatorQueue,
    assignQueueItem,
    completeQueueItem
};