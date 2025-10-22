// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title SafetyLib
 * @notice Library for circuit breakers, rate limiting, and gas protection
 * @dev Prevents DoS attacks and ensures contract stability
 */
library SafetyLib {
    
    /**
     * @notice Rate limiter structure
     */
    struct RateLimiter {
        uint256 lastAction;        // Timestamp of last action
        uint256 actionCount;       // Actions in current window
        uint256 windowStart;       // Current window start
        uint256 maxActions;        // Max actions per window
        uint256 windowDuration;    // Window duration in seconds
    }
    
    /**
     * @notice Circuit breaker states
     */
    enum CircuitState {
        Closed,      // Normal operation
        Open,        // Circuit broken, blocking operations  
        HalfOpen     // Testing if issue resolved
    }
    
    /**
     * @notice Circuit breaker structure
     */
    struct CircuitBreaker {
        CircuitState state;
        uint256 failureCount;
        uint256 lastFailureTime;
        uint256 nextAttemptTime;
        uint256 failureThreshold;
        uint256 recoveryTimeout;
    }
    
    /**
     * @notice Gas usage tracker
     */
    struct GasTracker {
        uint256 gasUsed;
        uint256 gasLimit;
        uint256 operationCount;
        uint256 maxOperations;
    }
    
    /**
     * @notice Events
     */
    event RateLimitExceeded(address indexed user, uint256 timestamp);
    event CircuitBreakerTriggered(string indexed operation, uint256 timestamp);
    event CircuitBreakerRecovered(string indexed operation, uint256 timestamp);
    event GasLimitApproached(string indexed operation, uint256 gasUsed, uint256 timestamp);
    
    /**
     * @notice Errors
     */
    error RateLimitExceededError();
    error CircuitBreakerOpen();
    error GasLimitExceeded();
    error ArraySizeExceeded(uint256 size, uint256 max);
    error OperationBlocked(string reason);
    
    /**
     * @notice Check rate limit
     * @param limiter Rate limiter storage reference
     * @param user User address for events
     * @return allowed True if operation allowed
     */
    function checkRateLimit(
        RateLimiter storage limiter,
        address user
    ) internal returns (bool allowed) {
        uint256 currentTime = block.timestamp;
        
        // Reset window if expired
        if (currentTime >= limiter.windowStart + limiter.windowDuration) {
            limiter.windowStart = currentTime;
            limiter.actionCount = 0;
        }
        
        // Check if limit exceeded
        if (limiter.actionCount >= limiter.maxActions) {
            emit RateLimitExceeded(user, currentTime);
            return false;
        }
        
        // Increment counter
        limiter.actionCount++;
        limiter.lastAction = currentTime;
        
        return true;
    }
    
    /**
     * @notice Initialize rate limiter
     * @param limiter Rate limiter storage reference
     * @param maxActions Maximum actions per window
     * @param windowDuration Window duration in seconds
     */
    function initRateLimiter(
        RateLimiter storage limiter,
        uint256 maxActions,
        uint256 windowDuration
    ) internal {
        limiter.maxActions = maxActions;
        limiter.windowDuration = windowDuration;
        limiter.windowStart = block.timestamp;
        limiter.actionCount = 0;
    }
    
    /**
     * @notice Check circuit breaker state
     * @param breaker Circuit breaker storage reference
     * @param operation Operation name for events
     * @return allowed True if operation allowed
     */
    function checkCircuitBreaker(
        CircuitBreaker storage breaker,
        string memory operation
    ) internal returns (bool allowed) {
        uint256 currentTime = block.timestamp;
        
        if (breaker.state == CircuitState.Open) {
            if (currentTime >= breaker.nextAttemptTime) {
                breaker.state = CircuitState.HalfOpen;
                return true;
            } else {
                emit CircuitBreakerTriggered(operation, currentTime);
                return false;
            }
        }
        
        return true;
    }
    
    /**
     * @notice Record circuit breaker failure
     * @param breaker Circuit breaker storage reference
     * @param operation Operation name for events
     */
    function recordFailure(
        CircuitBreaker storage breaker,
        string memory operation
    ) internal {
        breaker.failureCount++;
        breaker.lastFailureTime = block.timestamp;
        
        if (breaker.failureCount >= breaker.failureThreshold) {
            breaker.state = CircuitState.Open;
            breaker.nextAttemptTime = block.timestamp + breaker.recoveryTimeout;
            emit CircuitBreakerTriggered(operation, block.timestamp);
        }
    }
    
    /**
     * @notice Record circuit breaker success
     * @param breaker Circuit breaker storage reference
     * @param operation Operation name for events
     */
    function recordSuccess(
        CircuitBreaker storage breaker,
        string memory operation
    ) internal {
        if (breaker.state == CircuitState.HalfOpen) {
            breaker.state = CircuitState.Closed;
            breaker.failureCount = 0;
            emit CircuitBreakerRecovered(operation, block.timestamp);
        }
    }
    
    /**
     * @notice Initialize circuit breaker
     * @param breaker Circuit breaker storage reference
     * @param failureThreshold Number of failures to trigger
     * @param recoveryTimeout Time to wait before retry
     */
    function initCircuitBreaker(
        CircuitBreaker storage breaker,
        uint256 failureThreshold,
        uint256 recoveryTimeout
    ) internal {
        breaker.state = CircuitState.Closed;
        breaker.failureThreshold = failureThreshold;
        breaker.recoveryTimeout = recoveryTimeout;
        breaker.failureCount = 0;
    }
    
    /**
     * @notice Check array size limit
     * @param arraySize Size of array to check
     * @param maxSize Maximum allowed size
     */
    function enforceArrayLimit(uint256 arraySize, uint256 maxSize) internal pure {
        if (arraySize > maxSize) {
            revert ArraySizeExceeded(arraySize, maxSize);
        }
    }
    
    /**
     * @notice Check batch operation size
     * @param batchSize Size of batch operation
     * @param maxBatchSize Maximum allowed batch size
     */
    function enforceBatchLimit(uint256 batchSize, uint256 maxBatchSize) internal pure {
        if (batchSize > maxBatchSize) {
            revert ArraySizeExceeded(batchSize, maxBatchSize);
        }
    }
    
    /**
     * @notice Initialize gas tracker
     * @param tracker Gas tracker storage reference
     * @param gasLimit Maximum gas to use
     * @param maxOperations Maximum operations to perform
     */
    function initGasTracker(
        GasTracker storage tracker,
        uint256 gasLimit,
        uint256 maxOperations
    ) internal {
        tracker.gasLimit = gasLimit;
        tracker.maxOperations = maxOperations;
        tracker.gasUsed = 0;
        tracker.operationCount = 0;
    }
    
    /**
     * @notice Check gas usage and operation count
     * @param tracker Gas tracker storage reference
     * @param operation Operation name for events
     * @return canContinue True if can continue operations
     */
    function checkGasUsage(
        GasTracker storage tracker,
        string memory operation
    ) internal returns (bool canContinue) {
        uint256 gasUsed = tracker.gasUsed + (tracker.gasUsed == 0 ? 0 : gasleft());
        
        if (gasUsed >= tracker.gasLimit * 80 / 100) { // 80% threshold
            emit GasLimitApproached(operation, gasUsed, block.timestamp);
        }
        
        if (gasUsed >= tracker.gasLimit || 
            tracker.operationCount >= tracker.maxOperations) {
            return false;
        }
        
        tracker.gasUsed = gasUsed;
        tracker.operationCount++;
        
        return true;
    }
    
    /**
     * @notice Safe pagination parameters
     * @param offset Requested offset
     * @param limit Requested limit
     * @param maxLimit Maximum allowed limit
     * @param totalItems Total items available
     * @return safeOffset Safe offset to use
     * @return safeLimit Safe limit to use
     */
    function safePagination(
        uint256 offset,
        uint256 limit,
        uint256 maxLimit,
        uint256 totalItems
    ) internal pure returns (uint256 safeOffset, uint256 safeLimit) {
        // Ensure offset doesn't exceed total items
        safeOffset = offset >= totalItems ? 0 : offset;
        
        // Cap limit to maximum allowed
        safeLimit = limit > maxLimit ? maxLimit : limit;
        
        // Ensure we don't exceed total items
        if (safeOffset + safeLimit > totalItems) {
            safeLimit = totalItems > safeOffset ? totalItems - safeOffset : 0;
        }
        
        return (safeOffset, safeLimit);
    }
    
    /**
     * @notice Validate address array for duplicates and zero addresses
     * @param addresses Array to validate
     * @return isValid True if array is valid
     */
    function validateAddressArray(address[] memory addresses) internal pure returns (bool isValid) {
        for (uint256 i = 0; i < addresses.length; i++) {
            if (addresses[i] == address(0)) {
                return false;
            }
            
            // Check for duplicates
            for (uint256 j = i + 1; j < addresses.length; j++) {
                if (addresses[i] == addresses[j]) {
                    return false;
                }
            }
        }
        
        return true;
    }
    
    /**
     * @notice Check time-based cooldown
     * @param lastAction Timestamp of last action
     * @param cooldownPeriod Cooldown duration in seconds
     * @return canProceed True if cooldown period has elapsed
     */
    function checkCooldown(
        uint256 lastAction,
        uint256 cooldownPeriod
    ) internal view returns (bool canProceed) {
        return block.timestamp >= lastAction + cooldownPeriod;
    }
    
    /**
     * @notice Progressive fee calculator (increases with usage)
     * @param baseAmount Base amount
     * @param usageCount Current usage count
     * @param multiplier Fee multiplier per usage
     * @param maxMultiplier Maximum multiplier
     * @return fee Calculated fee
     */
    function calculateProgressiveFee(
        uint256 baseAmount,
        uint256 usageCount,
        uint256 multiplier,
        uint256 maxMultiplier
    ) internal pure returns (uint256 fee) {
        uint256 totalMultiplier = 100 + (usageCount * multiplier);
        if (totalMultiplier > maxMultiplier) {
            totalMultiplier = maxMultiplier;
        }
        
        return (baseAmount * totalMultiplier) / 100;
    }
    
    /**
     * @notice Validate string input (length and characters)
     * @param input String to validate
     * @param maxLength Maximum allowed length
     * @return isValid True if string is valid
     */
    function validateString(
        string memory input,
        uint256 maxLength
    ) internal pure returns (bool isValid) {
        bytes memory inputBytes = bytes(input);
        
        if (inputBytes.length == 0 || inputBytes.length > maxLength) {
            return false;
        }
        
        // Check for valid ASCII characters only
        for (uint256 i = 0; i < inputBytes.length; i++) {
            if (inputBytes[i] < 0x20 || inputBytes[i] > 0x7E) {
                return false;
            }
        }
        
        return true;
    }
    
    /**
     * @notice Emergency brake function
     * @param isEmergency Emergency state
     * @param reason Reason for emergency stop
     */
    function emergencyBrake(bool isEmergency, string memory reason) internal pure {
        if (isEmergency) {
            revert OperationBlocked(reason);
        }
    }
    
    /**
     * @notice Check if contract call is safe
     * @param target Contract to call
     * @param data Call data
     * @return isSafe True if call appears safe
     */
    function isSafeCall(address target, bytes memory data) internal view returns (bool isSafe) {
        // Basic checks
        if (target == address(0) || data.length == 0) {
            return false;
        }
        
        // Check if target has code
        uint256 codeSize;
        assembly {
            codeSize := extcodesize(target)
        }
        
        return codeSize > 0;
    }
}